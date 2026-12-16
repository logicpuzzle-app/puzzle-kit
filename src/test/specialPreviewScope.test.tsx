import { afterEach, expect, it } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { useSpecialPreview } from '../hooks/useSpecialPreview';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { gridCellAt } from '../utils/gridReferences';
import { getCellPolygon, getCellVertices } from '../utils/topology/queries';

afterEach(cleanup);

function setup(file = JSON.stringify(opaque), kind: 'thermo' | 'arrow' | 'path' | 'cage' | 'boxline' = 'thermo') {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(file)).toBe(true);
  store.getState().setActiveLayer('problem');
  store.getState().setTool(`special-${kind}`, 'special');
  const wrapper = ({ children }: { children: ReactNode }) => <PuzzleStoreProvider store={store}>{children}</PuzzleStoreProvider>;
  function show(specialPath: string[], hoverCell: string | null = null) {
    const { result, unmount } = renderHook(() => useSpecialPreview({ specialPath, hoverCell }), { wrapper });
    const seen = result.current;
    unmount();
    return seen;
  }
  return { store, show };
}

it.each(['thermo', 'path', 'arrow', 'cage', 'boxline'] as const)('draws a %s preview only when every referenced cell resolves', tool => {
  const { store, show } = setup(undefined, tool);
  const original = show(['a|b', 'A'], 'cell-0-0');
  expect(original.specialToolType).toBe(tool);
  expect(original.specialPreviewCells.map(c => c.cellId)).toEqual(['a|b', 'A', 'cell-0-0']);
  expect(original.specialPreviewPoints).toEqual([{ x: 52, y: 52 }, { x: 52, y: 116 }, { x: 116, y: 52 }]);
  expect(show(['a|b', 'cell-1-1', 'A']).specialPreviewPoints).toEqual([]);
  expect(show(['a|b', 'A'], 'cell-1-1').specialPreviewCells).toEqual([]);
  const { topology, grid } = store.getState();
  store.setState({ grid: { ...grid, outboardCells: ['A'] } });
  expect(show(['a|b', 'A']).specialPreviewCells).toEqual([]);
  store.setState({ grid: { ...grid, voidCells: ['A'] } });
  expect(show(['a|b', 'A']).specialPreviewCells).toEqual([]);
  const cells = new Map(topology!.cells);
  cells.set('A', { ...cells.get('A')!, outboard: true });
  store.setState({ grid, topology: { ...topology!, cells } });
  expect(show(['a|b', 'A']).specialPreviewCells).toEqual([]);
});

it('never guesses the reference mode from the existence or spelling of a key', () => {
  const { store, show } = setup();
  const { grid } = store.getState();
  const path = [gridCellAt(grid, 0, 0)!, gridCellAt(grid, 1, 0)!];
  store.setState({ topology: null, useTopology: true });
  expect(show(path).specialPreviewCells).toEqual([]);
  store.setState({ useTopology: false });
  expect(show(path).specialPreviewCells.map(c => c.cellId)).toEqual(path);
  expect(show([path[0], 'a|b', path[1]]).specialPreviewPoints).toEqual([]);
  store.setState({ grid: { ...grid, outboardCells: [path[1]] } });
  expect(show(path).specialPreviewCells).toEqual([]);
  store.setState({ grid: { ...grid, disabledCells: [path[1]] } });
  expect(show(path).specialPreviewCells).toEqual([]);
});

it('resolves each waypoint as a cell, including after moving or renaming a key shared by a vertex', () => {
  const renamed = JSON.stringify(opaque).replaceAll('"a|b"', '"42"');
  const moved = renamed.replaceAll('"42"', '"swap"').replaceAll('"cell-0-0"', '"42"').replaceAll('"swap"', '"cell-0-0"');
  const a = setup(renamed);
  expect(a.store.getState().topology!.vertices.has('42')).toBe(true);
  expect(a.show(['42']).specialPreviewPoints).toEqual([{ x: 52, y: 52 }]);
  expect(a.show(['a|b']).specialPreviewPoints).toEqual([]);
  expect(setup(moved).show(['42']).specialPreviewPoints).toEqual([{ x: 116, y: 52 }]);
});

it('suppresses the complete preview when a boundary vertex is missing or resolves to another key', () => {
  const { store, show } = setup(undefined, 'cage');
  const topology = store.getState().topology!;
  const [corner, other] = topology.cells.get('A')!.boundaryVertices;
  expect(getCellPolygon(topology, 'A')).toHaveLength(4);
  const vertices = new Map(topology.vertices);
  vertices.delete(corner);
  const broken = { ...topology, vertices };
  store.setState({ topology: broken });
  expect(getCellVertices(broken, 'A')).toEqual([]);
  expect(getCellPolygon(broken, 'A')).toEqual([]);
  expect(show(['A']).specialPreviewCells).toEqual([]);
  vertices.set(corner, vertices.get(other)!);
  expect(show(['A']).specialPreviewCells).toEqual([]);
  vertices.set(corner, { ...topology.vertices.get(corner)!, position: { x: Number.NaN, y: 0 } });
  expect(show(['A']).specialPreviewCells).toEqual([]);
});
