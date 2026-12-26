import type { GridConfig, PuzzleElements } from '../types';
import { loadSolverKit } from './solverKit';
import { sdkProviders, solverKitUrl, UnsupportedSolverInput } from './sdkInput';
import { solverKitResult, InvalidSolverOutput } from './sdkResult';
import type { SolveResult } from './types';

export class SolverCancelledError extends Error {
  constructor(message = 'Solver cancelled') {
    super(message);
    this.name = 'SolverCancelledError';
  }
}

export type SolveAttempt = 'standard' | 'extended';
const failure = (errorCode: SolveResult['errorCode'], error: string): SolveResult =>
  ({ success: false, status: 'error', errorCode, error });

async function run(pid: string, grid: GridConfig, problem: PuzzleElements, signal: AbortSignal): Promise<SolveResult> {
  let url: string;
  try {
    url = solverKitUrl(pid, grid, problem);
  } catch (error) {
    if (error instanceof UnsupportedSolverInput) return failure(error.reason, error.message);
    return failure('unsupportedInput', new UnsupportedSolverInput().message);
  }
  try {
    const sdk = await loadSolverKit();
    signal.throwIfAborted();
    const kind = sdk.supportedKind(url);
    if (!kind) return failure('unsupportedInput', new UnsupportedSolverInput().message);
    const result = await sdk.solve(url, { signal, threads: 1 });
    signal.throwIfAborted();
    if (result.status === 'invalid' || result.status === 'unsupported') {
      return failure('unsupportedInput', new UnsupportedSolverInput().message);
    }
    if (result.status !== 'ok') return failure('loadFailed', 'solver-kit could not run.');
    try {
      if (result.kind !== kind) throw new InvalidSolverOutput();
      return solverKitResult(pid, grid, problem, result);
    } catch {
      return failure('invalidSolution', new InvalidSolverOutput().message);
    }
  } catch {
    signal.throwIfAborted();
    return failure('loadFailed', 'Could not load solver-kit.');
  }
}

// SDK v1 has one active request per imported module and aborts the previous
// request on solve(). Serialize access across stores and the compatibility API.
let queue = Promise.resolve();

export class SolverWorkerManager {
  private pending = new Map<string, AbortController>();
  private serial = 0;
  private terminated = false;

  constructor(private readonly types: readonly string[] = [...sdkProviders],
    private readonly Cancelled: typeof SolverCancelledError = SolverCancelledError,
    private readonly prefix = 'solve-') {}

  async solve(pid: string, grid: GridConfig, problem: PuzzleElements, signal?: AbortSignal,
    attempt: SolveAttempt = 'standard'): Promise<SolveResult> {
    const deadline = attempt === 'extended' ? 120_000 : 30_000;
    if (this.terminated) throw new Error('Worker manager has been terminated');
    if (signal?.aborted) throw new this.Cancelled();
    if (!this.hasSolver(pid)) return failure('unsupportedInput', new UnsupportedSolverInput().message);
    // Preserve the original worker's copy-on-send semantics even while queued.
    const input = structuredClone({ grid, problem });
    const id = this.prefix + ++this.serial;
    const controller = new AbortController();
    this.pending.set(id, controller);
    const cancel = () => controller.abort(new this.Cancelled());
    signal?.addEventListener('abort', cancel, { once: true });
    let timedOut = false;
    const stopped = new Promise<never>((_, reject) => {
      controller.signal.addEventListener('abort', () => reject(controller.signal.reason), { once: true });
    });
    const task = queue.then(async () => {
      controller.signal.throwIfAborted();
      // The budget starts when this request gains access to the SDK.
      const timer = setTimeout(() => { timedOut = true; controller.abort(); }, deadline);
      try {
        return await Promise.race([stopped, run(pid, input.grid, input.problem, controller.signal)]);
      } finally {
        clearTimeout(timer);
      }
    });
    queue = task.then(() => {}, () => {});
    try {
      // Cancelling a queued request settles it immediately.
      return await Promise.race([stopped, task]);
    } catch (error) {
      if (timedOut) return { success: false, status: 'timeout', time: deadline };
      throw error;
    } finally {
      signal?.removeEventListener('abort', cancel);
      this.pending.delete(id);
    }
  }

  hasSolver(pid: string) { return this.types.includes(pid); }
  getSupportedTypes(): readonly string[] { return [...this.types]; }
  isRunning() { return this.pending.size > 0; }
  cancel(requestId: string) {
    this.pending.get(requestId)?.abort(new this.Cancelled());
    this.pending.delete(requestId);
  }
  cancelAll() {
    for (const id of this.pending.keys()) this.cancel(id);
  }
  terminate() {
    this.terminated = true;
    for (const controller of this.pending.values()) controller.abort(new Error('Worker terminated'));
    this.pending.clear();
  }
}

export const solverWorkerManager = new SolverWorkerManager();
