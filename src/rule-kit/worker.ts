import type { GridConfig, PuzzleElements } from '../types';
import type { SolveResult } from '../solver/types';
import { prepareRuleBoard, type ProgramProblem } from './nativeProgram';
import { runtimeFamily, type InstalledProgram } from './runtime';
import { collectionExchange, exampleFile, ringSample } from './ringProblem';
import { verifyExampleFile } from './exampleData';
import { engineExample, engineExampleFile } from './engineExamples';
import { installedExamples } from './programProvider';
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

export class ProgramTimeout extends Error {}
export const EXAMPLE_TIMEOUT_MS = 30_000;

interface ProgramRequest {
  op: string;
  constraints: readonly Constraint[];
  puzzle: ProgramProblem;
}

export async function requestProgram(request: ProgramRequest, signal: AbortSignal, timeoutMs = 30000): Promise<unknown> {
  signal.throwIfAborted();
  if (runtimeFamily(request.constraints) === 'engine') return send(request, signal, timeoutMs, false);
  const { payload, receive } = collectionExchange(request);
  const data = receive(await send(payload, signal, timeoutMs, true));
  // This provider omits facts on an unsatisfiable board. Never drop an
  // unexpected output to make it look like a valid empty solution.
  if (request.op === 'analyze' && data && typeof data === 'object' && 'status' in data &&
      data.status === 'none' && Object.keys(data).length === 1) return { status: 'none', facts: {} };
  return data;
}

async function readExamples(path: string, signal: AbortSignal) {
  const response = await fetch(path, { signal, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
  if (!response.ok || Number(response.headers.get('content-length')) > 2_000_000) throw Error('Cannot read collection');
  const bytes = await response.arrayBuffer();
  signal.throwIfAborted();
  if (bytes.byteLength > 2_000_000) throw Error('Oversized example file');
  return bytes;
}

export async function loadProgramExample(program: InstalledProgram, number: number, signal: AbortSignal) {
  if (program.collection) return loadCollectionExample(program, number, signal);
  if (!program.exampleDigest || program.branch || !program.board?.sample ||
      !Number.isSafeInteger(number) || number < 1 || number > program.examples.base)
    throw Error('Missing program example');
  const installed = installedExamples(program, signal);
  if (installed) {
    const example = await engineExample(program, number, await installed.bytes);
    installed.current();
    return example;
  }
  const description = await send({ op: 'describe', constraints: program.constraints, puzzle: {} }, signal, EXAMPLE_TIMEOUT_MS, false);
  signal.throwIfAborted();
  const bytes = await readExamples(engineExampleFile(program, description), signal);
  const ready = await engineExample(program, number, bytes);
  signal.throwIfAborted();
  return ready;
}

export async function loadCollectionExample(program: InstalledProgram, number: number, signal: AbortSignal) {
  const { constraints, board, examples } = program;
  if (!program.collection || !board?.ring || !Number.isSafeInteger(number) || number < 1 || number > examples.base)
    throw Error('Missing collection example');
  const description = await send({ op: 'describe', constraints }, signal, EXAMPLE_TIMEOUT_MS, true);
  signal.throwIfAborted();
  const path = exampleFile(program, description);
  const bytes = await readExamples(path, signal);
  if (program.collection.examplesFile) await verifyExampleFile(bytes, program.collection.examplesFile.sha256);
  signal.throwIfAborted();
  const data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (!Array.isArray(data) || data.length !== examples.base) throw Error('Unexpected example count');
  const sample = ringSample(data[number - 1], board);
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
