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

it.each(['cell', 'vertex'] as const)('replaces fill and dot with identical colors on the same %s, as one stroke', target => {
  const { store, result, first } = setup();
  const vertex = store.getState().topology!.vertices.get(first.boundaryVertices[0])!;
  const point = target === 'cell' ? first.center : vertex.position;
  const marks = () => {
    const { answer } = store.getState().puzzle;
    return Object.values(target === 'cell' ? answer.surfaces : answer.vertexSurfaces ?? {});
  };
  act(() => {
    const s = store.getState();
    s.setToolSettings({ inputConstraint: 'none', surfaceTarget: target });
    // Old saves omit displayMode for ordinary filled surfaces.
    if (target === 'cell') s.addSurface({ cellId: first.id, layer: 'answer', color: '#000000' });
    else s.addVertexSurface({ vertexId: vertex.id, layer: 'answer', color: '#000000' });
  });
  const initial = marks();
  const stroke = (dot: boolean, shift = false) => {
    act(() => store.getState().setTool(dot ? 'surface-dot' : 'surface-fill', 'surface'));
    act(() => {
      result.current.resetSurfaceFillModes();
      store.getState().startHistoryGroup();
      result.current.handleSurfaceTool(point, false, shift);
      store.getState().endHistoryGroup();
    });
  };
  stroke(true);
  expect(marks()).toMatchObject([{ displayMode: 'dot', color: '#000000' }]);
  const dot = marks();
  act(() => store.getState().undo());
  expect(marks()).toEqual(initial);
  act(() => store.getState().redo());
  expect(marks()).toEqual(dot);
  stroke(false);
  expect(marks()).toMatchObject([{ displayMode: 'fill', color: '#000000' }]);
  stroke(true, true);
  expect(marks()).toHaveLength(0);
  act(() => store.getState().undo());
  stroke(false);
  expect(marks()).toHaveLength(0);
});

it('erases only a matching color and mode along a drag and treats legacy fills as fills', () => {
  const { store, result, first, second } = setup();
  act(() => {
    const s = store.getState();
    s.setToolSettings({ inputConstraint: 'none' });
    s.addSurface({ cellId: first.id, layer: 'answer', color: '#000000' });
    s.addSurface({ cellId: second.id, layer: 'answer', color: '#000000', displayMode: 'dot' });
  });
  act(() => {
    result.current.handleSurfaceTool(first.center, false);
    result.current.handleSurfaceTool(second.center, false);
  });
  const marks = () => Object.values(store.getState().puzzle.answer.surfaces);
  expect(marks()).toMatchObject([{ cellId: second.id, displayMode: 'dot' }]);
  act(() => {
    result.current.resetSurfaceFillModes();
    result.current.handleSurfaceTool(second.center, true);
  });
  expect(marks()).toMatchObject([{ cellId: second.id, displayMode: 'fill', color: '#00ff00' }]);
});

it('allows a dot on each adjacent cell during a no-adjacent stroke', () => {
  const { store, result, first, second } = setup();
  act(() => store.getState().setTool('surface-dot', 'surface'));
  act(() => {
    result.current.handleSurfaceTool(first.center, false);
    result.current.handleSurfaceTool(second.center, false);
  });
  expect(Object.values(store.getState().puzzle.answer.surfaces)).toMatchObject([{ displayMode: 'dot' }, { displayMode: 'dot' }]);
});

it('switches away from a vertex brush in terrain presets and never stores a secondary color on right click', () => {
  const { store, result, first, second } = setup();
  act(() => {
    const s = store.getState();
    s.setActiveLayer('problem');
    s.setToolSettings({ surfaceTarget: 'vertex', secondaryColor: '#f00' });
    s.setCurrentSchemaId('icewalk');
    s.setInputMode('ice');
  });
  expect(store.getState().toolSettings.surfaceTarget).toBe('cell');
  const touch = (cell: typeof first, right: boolean) => act(() => {
    result.current.resetSurfaceFillModes();
    result.current.handleSurfaceTool(cell.center, right);
  });
  touch(first, false);
  const before = store.getState().puzzle.problem.surfaces;
  expect(Object.values(before)).toEqual([expect.objectContaining({ cellId: first.id, color: '#C0E0FF' })]);
  touch(second, true);
  expect(store.getState().puzzle.problem.surfaces).toEqual(before);
  touch(first, true);
  expect(store.getState().puzzle.problem.surfaces).toEqual({});
  act(() => store.getState().undo());
  expect(store.getState().puzzle.problem.surfaces).toEqual(before);
});
