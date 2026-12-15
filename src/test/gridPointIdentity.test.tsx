import { renderHook, cleanup } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useGridPointUtils } from '../hooks/useGridPointUtils';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { resolveCell, resolveGridPoint } from '../utils/pointResolver';

afterEach(cleanup);
it('snaps a playable Grid cell to its actual corners and edges across the outer margin', () => {
  const store = createPuzzleStore().useStore;
  const grid = { ...store.getState().grid, gridType: 'square' as const, rows: 2, cols: 2,
    marginLeft: 2, marginTop: 1, marginRight: 0, marginBottom: 0, outerPadding: 20, cellSize: 40 };
  const context = { grid, useTopology: false, topology: null };
  store.setState(context);
  const { result } = renderHook(() => useGridPointUtils(grid), {
    wrapper: ({ children }) => <PuzzleStoreProvider store={store}>{children}</PuzzleStoreProvider>,
  });
  const { getInterpolatedPointPath, buildPointId } = result.current;
  const cell = resolveGridPoint({ x: 120, y: 80 }, context, ['cell'])!;
  const corner = resolveGridPoint({ x: 100, y: 60 }, context, ['vertex'])!;
  const left = resolveGridPoint({ x: 100, y: 80 }, context, ['edge'])!;
  expect(resolveCell({ x: 120, y: 80 }, context)?.cellId).toBe('cell-0-0');
  expect(cell).toMatchObject({ id: 'cell-0-0', type: 'cell' });
  expect(corner).toMatchObject({ id: 'vertex-1-2', type: 'vertex' });
  expect(left).toMatchObject({ id: 'edge-v-1-2', type: 'edge' });
  expect(getInterpolatedPointPath(cell, left, ['orthogonal'], true)).toEqual([left]);
  expect(getInterpolatedPointPath(cell, corner, ['diagonal'], true)).toEqual([corner]);
  expect(getInterpolatedPointPath(cell, { id: 'vertex-0-0', type: 'vertex' }, ['diagonal'], true)).toBeNull();
  expect(buildPointId(10, 1, 'cell')).toBeUndefined();
  expect(buildPointId(0, 0, 'unknown')).toBeUndefined();
});
