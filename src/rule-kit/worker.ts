import type { GridConfig, PuzzleElements } from '../types';
import type { SolveResult } from '../solver/types';
import { prepareRuleBoard, type ProgramProblem } from './nativeProgram';
import { runtimeFamily, type InstalledProgram } from './runtime';
import { exampleFile, ringProblem, ringSample } from './ringProblem';
import type { Constraint } from './sets';
import type { ProgramSource } from './branchExamples';

/** A solve belongs to the original board projection only. */
export async function solveProgram(source: ProgramSource, grid: GridConfig, problem: PuzzleElements,
  signal: AbortSignal, timeoutMs = 30000): Promise<SolveResult> {
  signal.throwIfAborted();
  const view = prepareRuleBoard(source, grid, problem);
  const started = performance.now();
  try {
    const data = await requestProgram(view.request, signal, timeoutMs);
    return { ...view.result(data), time: Math.round(performance.now() - started) };
  } catch (error) {
    if (error instanceof ProgramTimeout) return { success: false, status: 'timeout', time: Math.round(performance.now() - started) };
    throw error;
  }
}

class ProgramTimeout extends Error {}

interface ProgramRequest {
  op: string;
  constraints: readonly Constraint[];
  puzzle: ProgramProblem;
}

export async function requestProgram(request: ProgramRequest, signal: AbortSignal, timeoutMs = 30000): Promise<unknown> {
  signal.throwIfAborted();
  if (runtimeFamily(request.constraints) === 'engine') return send(request, signal, timeoutMs, false);
  const puzzle = ringProblem(request.constraints, request.puzzle);
  const data = await send({ ...request, puzzle }, signal, timeoutMs, true);
  // This provider omits facts on an unsatisfiable board. Never drop an
  // unexpected output to make it look like a valid empty solution.
  if (request.op === 'analyze' && data && typeof data === 'object' && 'status' in data &&
      data.status === 'none' && Object.keys(data).length === 1) return { status: 'none', facts: {} };
  return data;
}

export async function loadCollectionExample(program: InstalledProgram, number: number, signal: AbortSignal) {
  const { constraints, board, examples } = program;
  if (!program.collection || !board?.ring || !Number.isSafeInteger(number) || number < 1 || number > examples.base)
    throw Error('Missing collection example');
  const description = await send({ op: 'describe', constraints }, signal, 30000, true);
  signal.throwIfAborted();
  const path = exampleFile(program, description);
  const response = await fetch(path, { signal, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
  if (!response.ok || Number(response.headers.get('content-length')) > 2_000_000) throw Error('Cannot read collection');
  const data: unknown = await response.json();
  signal.throwIfAborted();
  if (!Array.isArray(data) || data.length !== examples.base) throw Error('Unexpected example count');
  const sample = ringSample(data[number - 1], board.ring);
  return { ...program, board: { ...board, sample } };
}

/** One job per worker. Both modules may be busy in synchronous Wasm.
 * Only the collection worker wraps the message in a request envelope. */
function send(request: object, signal: AbortSignal, timeoutMs: number, collection: boolean): Promise<unknown> {
  signal.throwIfAborted();
  const worker = new Worker(collection ? '/rule-tapa/js/kit/worker.js' : '/rule-engine/js/solver.worker.js', { type: 'module' });
  const id = 1;
  return new Promise<unknown>((resolve, reject) => {
    let settled = false;
    function finish(action: () => void) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      worker.terminate();
      try { action(); } catch (error) { reject(error); }
    }
    const abort = () => finish(() => reject(signal.reason));
    const timer = setTimeout(() => finish(() => reject(new ProgramTimeout('Solver timeout'))), timeoutMs);
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }) => {
      if (collection) {
        if (data?.id !== id || data.failed || !Object.hasOwn(data, 'result'))
          return finish(() => reject(Error('Invalid collection worker reply')));
        return finish(() => resolve(data.result));
      }
      if (data?.progress !== undefined && data?.facts === undefined && !data.error) return;
      finish(() => resolve(data));
    };
    worker.onerror = event => {
      event.preventDefault();
      finish(() => reject(new Error(event.message || 'Rule solver unavailable')));
    };
    worker.onmessageerror = () => finish(() => reject(new Error('Unreadable rule solver response')));
    try { worker.postMessage(collection ? { id, request } : request); } catch (error) { finish(() => reject(error)); }
  });
}
