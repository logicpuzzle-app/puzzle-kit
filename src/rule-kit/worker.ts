import type { GridConfig, PuzzleElements } from '../types';
import type { SolveResult } from '../solver/types';
import { prepareRuleBoard } from './nativeProgram';
import type { Constraint } from './sets';

/** One request per worker. The installed engine has no request IDs and may be
 * busy in synchronous WASM, so cancellation must terminate its own worker. */
export async function solveProgram(constraints: readonly Constraint[], grid: GridConfig, problem: PuzzleElements,
  signal: AbortSignal, timeoutMs = 30000): Promise<SolveResult> {
  signal.throwIfAborted();
  const view = prepareRuleBoard(constraints, grid, problem);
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

export function requestProgram(request: object, signal: AbortSignal, timeoutMs = 30000): Promise<unknown> {
  signal.throwIfAborted();
  const worker = new Worker('/rule-engine/js/solver.worker.js', { type: 'module' });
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
      if (data?.progress !== undefined && data?.facts === undefined && !data.error) return;
      finish(() => resolve(data));
    };
    worker.onerror = event => {
      event.preventDefault();
      finish(() => reject(new Error(event.message || 'Rule solver unavailable')));
    };
    worker.onmessageerror = () => finish(() => reject(new Error('Unreadable rule solver response')));
    try { worker.postMessage(request); } catch (error) { finish(() => reject(error)); }
  });
}
