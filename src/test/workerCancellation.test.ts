import { expect, it, vi } from 'vitest';
import { parsePuzzlinkUrl } from '../utils/penpaCompat';
import { solverWorkerManager, SolverCancelledError } from '../solver/workerManager';
import { cspuzWorkerManager, CspuzSolverCancelledError } from '../solver/cspuzWorkerManager';

const PendingWorker = vi.hoisted(() => class {
  static active: PendingWorker[] = [];
  constructor() { PendingWorker.active.push(this); }
  postMessage = vi.fn();
  terminate = vi.fn();
});
vi.mock('../solver/solver.worker?worker', () => ({ default: PendingWorker }));
vi.mock('../solver/cspuz.worker?worker', () => ({ default: PendingWorker }));

for (const [name, manager, error] of [
  ['solver-kit', solverWorkerManager, SolverCancelledError],
  ['cspuz', cspuzWorkerManager, CspuzSolverCancelledError],
] as const) {
  it(name + ' cancels every pending solve and starts the next one on a fresh worker', async () => {
    const { grid, state } = parsePuzzlinkUrl('https://puzz.link/p?nurikabe/3/3/1g1i1g1')!;
    const solve = () => manager.solve('nurikabe', grid, state.problem);
    const pending = Promise.allSettled([solve(), solve()]);
    const worker = PendingWorker.active.at(-1)!;
    expect(worker.postMessage).toHaveBeenCalledTimes(2);
    manager.cancelAll();
    for (const result of await pending) {
      expect(result.status).toBe('rejected');
      if (result.status === 'rejected') expect(result.reason).toBeInstanceOf(error);
    }
    expect(manager.isRunning()).toBe(false);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    const another = solve();
    expect(PendingWorker.active.at(-1)).not.toBe(worker);
    manager.cancelAll();
    await expect(another).rejects.toBeInstanceOf(error);
  });
}

it('retires an unresponsive built-in worker without applying its late message', async () => {
  const { grid, state } = parsePuzzlinkUrl('https://puzz.link/p?nurikabe/3/3/1g1i1g1')!;
  vi.useFakeTimers();
  try {
    const run = () => solverWorkerManager.solve('nurikabe', grid, state.problem);
    const first = run();
    const old = PendingWorker.active.at(-1)!;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await first).toMatchObject({ success: false, status: 'timeout' });
    expect(old.terminate).toHaveBeenCalledOnce();
    const next = run();
    const current = PendingWorker.active.at(-1)!;
    expect(current).not.toBe(old);
    const { id } = current.postMessage.mock.calls[0][0];
    const fire = (worker: typeof old, status: string) =>
      (worker as unknown as Worker).onmessage!(new MessageEvent('message', { data: { id, result: { status } } }));
    fire(old, 'solved');
    fire(current, 'unsolvable');
    expect(await next).toMatchObject({ status: 'unsolvable' });
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    solverWorkerManager.cancelAll();
    vi.useRealTimers();
  }
});
