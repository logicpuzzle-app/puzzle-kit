import { afterEach, expect, it } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { useSurfaceToolHandler } from '../hooks/tool-handlers/useSurfaceToolHandler';
import { areCellsAdjacent } from '../hooks/tool-handlers/toolHandlerUtils';

afterEach(cleanup);

function setup() {
  const store = createPuzzleStore().useStore;
  store.getState().setActiveLayer('answer');
  store.getState().setTool('surface-fill', 'surface');
  store.getState().setToolSettings({ inputConstraint: 'noAdjacent', color: '#000000', secondaryColor: '#00ff00' });
  const { result } = renderHook(useSurfaceToolHandler, {
    wrapper: ({ children }) => <PuzzleStoreProvider store={store}>{children}</PuzzleStoreProvider>,
  });
  const cells = [...store.getState().topology!.cells.values()];
  const first = cells.find(c => c.index?.[0] === 1 && c.index[1] === 1)!;
  const second = cells.find(c => c.index?.[0] === 1 && c.index[1] === 2)!;
  return { store, result, first, second };
}

it.each(['dot', 'fill'] as const)('uses display mode, independent of the old color, when cycling %s in reverse', displayMode => {
  const { store, result, first, second } = setup();
  act(() => {
    store.getState().addLine({ from: first.id, to: second.id, fromType: 'cell', toType: 'cell',
      lineTarget: 'cell', layer: 'answer', color: '#000000', style: 'solid', thickness: 'normal' });
    store.getState().addSurface({ cellId: first.id, color: displayMode === 'dot' ? '#cc0000' : '#00ff00',
      displayMode, layer: 'answer' });
  });
  expect(Object.keys(store.getState().puzzle.answer.lines)).toHaveLength(1);
  const before = store.getState().puzzle.answer.surfaces;
  expect(Object.keys(before)).toHaveLength(1);
  store.getState().historyManager.clear();
  act(() => result.current.handleSurfaceCycleTool(first.center, true));
  if (displayMode === 'dot') {
    expect(store.getState().puzzle.answer.surfaces).toEqual(before);
    expect(store.getState().canUndo()).toBe(false);
  } else {
    expect(store.getState().puzzle.answer.surfaces).toEqual({});
    act(() => store.getState().undo());
    expect(store.getState().puzzle.answer.surfaces).toEqual(before);
  }
});

it('limits the set of visited cells and the erase mode to one layer and board', () => {
  const { store, result, first } = setup();
  act(() => result.current.handleSurfaceTool(first.center, false));
  act(() => result.current.handleSurfaceTool(first.center, false));
  expect(Object.keys(store.getState().puzzle.answer.surfaces)).toHaveLength(1);
  act(() => store.getState().setActiveLayer('problem'));
  act(() => result.current.handleSurfaceTool(first.center, false));
  expect(Object.keys(store.getState().puzzle.problem.surfaces)).toHaveLength(1);
  act(() => store.getState().newPuzzle({ rows: 9, cols: 9 }));
  act(() => store.getState().setActiveLayer('problem'));
  act(() => result.current.handleSurfaceTool(first.center, false));
  expect(Object.keys(store.getState().puzzle.problem.surfaces)).toHaveLength(1);
});

it('requires the requested topology and both endpoints to check adjacency', () => {
  const { store, first, second } = setup();
  const { grid, topology } = store.getState();
  expect(areCellsAdjacent('cell-0-0', 'cell-0-1', false, null, grid)).toBe(true);
  expect(areCellsAdjacent('cell-0-0', 'cell-0-1', true, null, grid)).toBe(false);
  expect(areCellsAdjacent(first.id, second.id, true, topology, grid)).toBe(true);
  const cells = new Map(topology!.cells);
  cells.delete(second.id);
  expect(areCellsAdjacent(first.id, second.id, true, { ...topology!, cells }, grid)).toBe(false);
});
