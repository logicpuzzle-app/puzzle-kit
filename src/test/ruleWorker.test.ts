import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { InstalledProgram } from '../rule-kit/runtime';
import { solveProgram } from '../rule-kit/worker';
import { cancelBoardSolve, runBoardSolve } from '../rule-kit/useBoardSolver';
import { createPuzzleStore } from '../store/puzzleStore';
import { createEmptyElements } from '../store/slices/elements/state';
import { getCellIndexMap } from '../utils/gridUtils';

const constraints = [{ type: 'output' as const, layer: 'shade' as const }];
const active = { schemaId: 'tapa', program: { name: 'Any name', constraints } as InstalledProgram };
const requests: StubWorker[] = [];
class StubWorker {
  postMessage = vi.fn();
  terminate = vi.fn();
  onmessage!: (ev: { data: unknown }) => void;
  onerror!: (ev: { message: string; preventDefault(): void }) => void;
  constructor(public url: string, public options: WorkerOptions) { requests.push(this); }
  reply(data: unknown) { this.onmessage({ data }); }
}
const solved = { status: 'unique', facts: { shade: [0, 1, 0, 0] } };

function setup() {
  const store = createPuzzleStore().useStore;
  store.getState().newPuzzle({ rows: 2, cols: 2, gridType: 'square' });
  store.getState().setCurrentSchemaId('tapa');
  return store;
}

beforeEach(() => { requests.length = 0; vi.stubGlobal('Worker', StubWorker); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('sends constraints only to the installed module and ignores progress as a final response', async () => {
  const store = setup();
  const task = runBoardSolve(store, active);
  const worker = requests[0];
  expect(worker.url).toBe('/rule-engine/js/solver.worker.js');
  expect(worker.options).toEqual({ type: 'module' });
  expect(worker.postMessage.mock.calls[0][0]).toEqual({ op: 'analyze', constraints,
    puzzle: { h: 2, w: 2, cells: [null, null, null, null] } });
  worker.reply({ progress: 'multiple' });
  expect(store.getState().isSolving).toBe(true);
  worker.reply(solved);
  await task;
  expect(store.getState()).toMatchObject({ isSolverMode: true, isSolving: false, solverStatus: 'solved', solverBackend: 'rule-engine' });
  const state = store.getState();
  const [mark] = Object.values(state.solverResult!.surfaces);
  const index = getCellIndexMap(state.grid).get(mark.cellId);
  expect(index?.row).toBeCloseTo(0);
  expect(index?.col).toBe(1);
  expect(worker.terminate).toHaveBeenCalledOnce();
  expect(state.puzzle.answer.surfaces).toEqual({});
});
it('terminates only the cancelled board and rejects replies from a superseded request', async () => {
  const a = setup(), b = setup();
  const original = runBoardSolve(a, active);
  const other = runBoardSolve(b, active);
  cancelBoardSolve(a.getState());
  expect(requests[0].terminate).toHaveBeenCalledOnce();
  expect(requests[1].terminate).not.toHaveBeenCalled();
  const retry = runBoardSolve(a, active);
  requests[0].reply(solved);
  requests[1].reply(solved);
  await Promise.all([original, other]);
  expect(a.getState().isSolving).toBe(true);
  expect(b.getState().solverStatus).toBe('solved');
  requests[2].reply({ status: 'none', facts: {} });
  await retry;
  expect(a.getState().solverStatus).toBe('unsolvable');
});
it('terminates a stale worker on editing and never installs its answer', async () => {
  const store = setup();
  const first = runBoardSolve(store, active);
  store.getState().newPuzzle({ rows: 2, cols: 2, gridType: 'square' });
  expect(requests[0].terminate).toHaveBeenCalledOnce();
  requests[0].reply(solved);
  await first;
  expect(store.getState()).toMatchObject({ solverResult: null, isSolving: false, solverRequest: null });
});
it('fails closed when a solution does not match the current shape', async () => {
  const store = setup();
  const pending = runBoardSolve(store, active);
  requests[0].reply({ status: 'unique', facts: { shade: [1] } });
  await pending;
  expect(store.getState()).toMatchObject({ solverStatus: 'error', isSolverMode: false, solverResult: null });
  expect(requests[0].terminate).toHaveBeenCalledOnce();
});
it('enforces a time budget and does not launch for an already cancelled request', async () => {
  const grid = setup().getState().grid;
  vi.useFakeTimers();
  const controller = new AbortController();
  const task = solveProgram(constraints, grid, createEmptyElements(), controller.signal, 20);
  vi.advanceTimersByTime(21);
  expect(await task).toMatchObject({ status: 'timeout', success: false });
  expect(requests[0].terminate).toHaveBeenCalledOnce();
  controller.abort();
  await expect(solveProgram(constraints, grid, createEmptyElements(), controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  expect(requests).toHaveLength(1);
});
