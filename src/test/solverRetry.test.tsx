import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SolverPanel } from '../components/panels/properties/SolverPanel';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { runBoardSolve } from '../rule-kit/useBoardSolver';
import { solverWorkerManager } from '../solver/workerManager';
import { createEmptyElements } from '../store/slices/elements/state';
import { open } from './roomFixture';

vi.mock('react-i18next', async importOriginal => ({
  ...await importOriginal<typeof import('react-i18next')>(),
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const timeout = { success: false, status: 'timeout' as const, time: 30_000 };

it('offers a fresh SDK attempt only after timeout and never labels an empty answer as partial', async () => {
  const { store } = open('waterwalk', true);
  const initial = store.getState();
  const solve = vi.spyOn(solverWorkerManager, 'solve').mockResolvedValueOnce(timeout);
  await runBoardSolve(store, null, false, undefined, 'extended');
  expect(solve).not.toHaveBeenCalled();
  await runBoardSolve(store, null);
  expect(solve).toHaveBeenCalledTimes(1);
  const panel = render(<PuzzleStoreProvider store={store}><SolverPanel /></PuzzleStoreProvider>);
  expect(panel.getByText('solver.noResultYet')).toBeVisible();
  expect(panel.queryByText('solver.partial')).toBeNull();
  expect(panel.queryByText('solver.timeoutSub')).toBeNull();
  let finish!: () => void;
  solve.mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve({ success: true, status: 'solved', answer: createEmptyElements() });
  }));
  fireEvent.click(panel.getByRole('button', { name: 'solver.retryExtended' }));
  expect(panel.getByText('solver.retrying')).toBeVisible();
  expect(solve).toHaveBeenCalledTimes(2);
  const [pid,grid,problem,signal,attempt] = solve.mock.calls[1];
  expect([pid,grid,problem]).toEqual(solve.mock.calls[0].slice(0,3));
  expect(attempt).toBe('extended');
  expect(signal).not.toBe(solve.mock.calls[0][3]);
  expect(signal?.aborted).toBe(false);
  fireEvent.click(panel.getByRole('button', { name: 'solver.cancel' }));
  expect(signal?.aborted).toBe(true);
  await act(async () => finish());
  expect(store.getState()).toMatchObject({
    isSolving: false, isExtendedSolve: false, solverStatus: null, solverResult: null,
  });
  expect(store.getState().puzzle).toBe(initial.puzzle);
  expect(store.getState().canUndo()).toBe(false);
});

it('refuses an extended attempt after editing, dismissing or switching backends', async () => {
  const { store } = open('forestwalk', true);
  const solve = vi.spyOn(solverWorkerManager, 'solve').mockResolvedValue(timeout);
  const state = store.getState();
  const retry = () => runBoardSolve(store, null, false, undefined, 'extended');
  state.enterSolverMode(timeout);
  state.exitSolverMode();
  await retry();
  state.enterSolverMode(timeout);
  state.removeNumber(Object.keys(state.puzzle.problem.numbers)[0]);
  await retry();
  expect(store.getState().solverStatus).toBeNull();
  state.setSolverBackend('rule-engine');
  state.enterSolverMode({ ...timeout, partialAnswer: createEmptyElements() });
  const panel = render(<PuzzleStoreProvider store={store}><SolverPanel /></PuzzleStoreProvider>);
  expect(panel.getByText('solver.timeoutSub')).toBeVisible();
  expect(panel.queryByText('solver.retryExtended')).toBeNull();
  await retry();
  expect(solve).not.toHaveBeenCalled();
});

it('discards a late extended result after the problem has changed', async () => {
  const { store } = open('morningwalk', true);
  store.getState().enterSolverMode(timeout);
  let finish!: () => void;
  const solve = vi.spyOn(solverWorkerManager, 'solve').mockImplementation(() => new Promise(resolve => {
    finish = () => resolve({ success: false, status: 'multiple', partialAnswer: createEmptyElements() });
  }));
  const retry = runBoardSolve(store, null, false, undefined, 'extended');
  const active = store.getState();
  expect(active.isExtendedSolve).toBe(true);
  active.removeNumber(Object.keys(active.puzzle.problem.numbers)[0]);
  expect(solve.mock.calls[0][3]?.aborted).toBe(true);
  finish();
  await retry;
  expect(store.getState().solverResult).toBeNull();
  expect(store.getState().solverStatus).toBeNull();
  expect(store.getState().isExtendedSolve).toBe(false);
  store.getState().undo();
  expect(store.getState().puzzle.problem).toEqual(active.puzzle.problem);
  expect(store.getState().solverStatus).toBeNull();
});
