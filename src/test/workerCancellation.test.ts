import { afterEach, expect, it, vi } from 'vitest';
import { parsePuzzlinkUrl } from '../utils/penpaCompat';
import { solverWorkerManager, SolverCancelledError } from '../solver/workerManager';
import { cspuzWorkerManager, CspuzSolverCancelledError } from '../solver/cspuzWorkerManager';
import { loadSolverKit } from '../solver/solverKit';
import type { KitResult } from '../solver/sdkResult';

vi.mock('../solver/solverKit', () => ({ loadSolverKit: vi.fn() }));
const signals: AbortSignal[] = [];
const hold = () => vi.mocked(loadSolverKit).mockResolvedValue({
  VERSION: '1.15.0', supportedKind: () => 'nurikabe',
  solve: (_url, { signal }) => {
    signals.push(signal);
    return new Promise<KitResult>(() => {});
  },
});
afterEach(() => {
  solverWorkerManager.cancelAll();
  cspuzWorkerManager.cancelAll();
  signals.length = 0;
  vi.useRealTimers();
  vi.resetAllMocks();
});
const { grid, state } = parsePuzzlinkUrl('https://puzz.link/p?nurikabe/3/3/1g1i1g1')!;

for (const [name, manager, error] of [
  ['solver-kit', solverWorkerManager, SolverCancelledError],
  ['cspuz', cspuzWorkerManager, CspuzSolverCancelledError],
] as const) {
  it(name + ' cancels an active and a queued request and starts a fresh one', async () => {
    hold();
    const solve = () => manager.solve('nurikabe', grid, state.problem);
    const pending = Promise.allSettled([solve(), solve()]);
    await vi.waitFor(() => expect(signals).toHaveLength(1));
    manager.cancelAll();
    for (const result of await pending) {
      expect(result.status).toBe('rejected');
      if (result.status === 'rejected') expect(result.reason).toBeInstanceOf(error);
    }
    expect(manager.isRunning()).toBe(false);
    expect(signals[0].aborted).toBe(true);
    const another = solve();
    await vi.waitFor(() => expect(signals).toHaveLength(2));
    expect(signals[1].aborted).toBe(false);
    manager.cancelAll();
    await expect(another).rejects.toBeInstanceOf(error);
  });
}

it('isolates editors cancelling their own queued or active request', async () => {
  hold();
  const first = new AbortController(), second = new AbortController();
  const a = solverWorkerManager.solve('nurikabe', grid, state.problem, first.signal);
  const b = solverWorkerManager.solve('nurikabe', grid, state.problem, second.signal);
  await vi.waitFor(() => expect(signals).toHaveLength(1));
  second.abort();
  await expect(b).rejects.toBeInstanceOf(SolverCancelledError);
  expect(signals[0].aborted).toBe(false);
  expect(solverWorkerManager.isRunning()).toBe(true);
  first.abort();
  await expect(a).rejects.toBeInstanceOf(SolverCancelledError);
  expect(signals[0].aborted).toBe(true);
  expect(signals).toHaveLength(1);
});

it('releases a stalled load on timeout and does not dispatch it after a retry', async () => {
  vi.useFakeTimers();
  let finish!: (sdk: Awaited<ReturnType<typeof loadSolverKit>>) => void;
  vi.mocked(loadSolverKit).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const run = solverWorkerManager.solve('nurikabe', grid, state.problem);
  await vi.advanceTimersByTimeAsync(30_000);
  expect(await run).toMatchObject({ status: 'timeout', success: false });
  hold();
  finish(await loadSolverKit());
  await vi.advanceTimersByTimeAsync(0);
  expect(signals).toHaveLength(0);
  expect(solverWorkerManager.isRunning()).toBe(false);
});
