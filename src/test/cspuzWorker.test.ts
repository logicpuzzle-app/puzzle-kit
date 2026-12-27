import { expect, test, vi } from 'vitest';
import { cspuzWorkerManager } from '../solver/cspuzWorkerManager';
import { loadSolverKit } from '../solver/solverKit';
import { parsePuzzlinkUrl } from '../utils/penpaCompat';
import { solverSlots } from '../solver/gridSlots';

vi.mock('../solver/solverKit', () => ({ loadSolverKit: vi.fn() }));

test('the compatibility API retries an unavailable SDK and preserves confirmed cells only', async () => {
  const { grid, state } = parsePuzzlinkUrl('https://puzz.link/p?nurikabe/3/3/1j4i')!;
  const solve = () => cspuzWorkerManager.solve('nurikabe', grid, state.problem);
  vi.mocked(loadSolverKit).mockRejectedValueOnce(new Error('503')).mockResolvedValueOnce({
    VERSION: '1.15.0', supportedKind: () => 'nurikabe',
    solve: async () => ({
      kind: 'nurikabe', status: 'ok', engine: 'cspuz-fallback', elapsedMs: 1, solutions: '2+', answerKind: 'common',
      raw: { board: { height: 3, width: 3, data: [
        { y: 1, x: 3, color: 'green', item: 'block' },
        { y: 1, x: 1, color: 'black', item: { kind: 'text', data: '1' } },
      ] } },
    }),
  });
  expect(await solve()).toMatchObject({ status: 'error', success: false, errorCode: 'loadFailed' });
  const result = await solve();
  expect(result).toMatchObject({ status: 'multiple', success: false });
  expect(Object.values(result.partialAnswer!.surfaces).map(cell => cell.cellId)).toEqual([solverSlots(grid).cell(0, 1)]);
  expect(result.partialAnswer!.numbers).toEqual({});
  expect(loadSolverKit).toHaveBeenCalledTimes(2);
});
