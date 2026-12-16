import { describe, expect, it } from 'vitest';
import { remapPuzzleElements, resizeTopology } from '../utils/topology/resize';
import { createPuzzleStore } from '../store/puzzleStore';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { gridCellAt, gridEndpoints, gridEdgeAt } from '../utils/gridReferences';

function load() {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  return store;
}
describe('cell reference migration', () => {
  it('changes exact typed references, never annotation keys or numeric external slots', () => {
    const layer = {
      numbers: { 'note-a-1': { cellId: ' β ' }, other: { cellId: 'a' }, keep: { cellId: 'β' } },
      symbols: { a: { pointType: 'vertex', cellId: 'a' } },
      lines: { l: { from: ' β ', fromType: 'cell', to: 'a', toType: 'vertex' },
        n: { from: 'a', to: 'other', lineTarget: 'cell' } },
      lineGroups: { g: { lineIds: ['l', 'n'] } },
      cages: { k: { cells: ['a', ' β '] } },
      specials: { s: { points: [' β ', 'β'] } },
      roomMap: { ' β ': 2, a: 3 },
      external: { 'a-1': { cell: 101 } },
    };
    const mapped = remapPuzzleElements(layer, new Map([[' β ', 'cell-0-0']]), ['a', 'cell-1-1']);
    expect(mapped.numbers).toEqual({ 'note-a-1': { cellId: 'cell-0-0' }, keep: { cellId: 'β' } });
    expect(mapped.symbols).toEqual(layer.symbols);
    expect(mapped.lines).toEqual({ l: { ...layer.lines.l, from: 'cell-0-0' } });
    expect(mapped.lineGroups.g.lineIds).toEqual(['l']);
    expect(mapped.cages).toEqual({});
    expect(mapped.specials.s.points).toEqual(['cell-0-0', 'β']);
    expect(mapped.roomMap).toEqual({ 'cell-0-0': 2 });
    expect(mapped.external).toEqual(layer.external);
    expect(layer.numbers['note-a-1'].cellId).toBe(' β ');
  });
  it('rejects a collision or a reference without the kind needed for migration', () => {
    expect(() => remapPuzzleElements({ roomMap: { a: 1, b: 2 } }, new Map([['a','b']]), [])).toThrow();
    expect(() => remapPuzzleElements({ lines: { l: { from: 'a', to: 'b' } } }, new Map([['a', 'c']]), [])).toThrow();
  });
  it('keeps a hidden cell in the owner graph across resize', () => {
    const store = load();
    store.getState().setCellDisabled('a|b', true);
    const { grid, topology } = store.getState();
    const result = resizeTopology(topology!, grid, { ...grid, cols: grid.cols + 1 });
    expect(result.cellIdMapping.get('a|b')).toBe('a|b');
  });
});

it('distinguishes margin cells from points beyond the outer perimeter', () => {
  const grid = { ...load().getState().grid, marginLeft: 1, marginTop: 2 };
  const shared = gridEdgeAt(grid, 'v', 2, 2)!;
  expect(gridEndpoints(grid, shared, 'cell')).toEqual([gridCellAt(grid, 0, 0), gridCellAt(grid, 0, 1)]);
  expect(gridEndpoints(grid, gridEdgeAt(grid, 'v', 2, 1)!, 'cell')).toEqual([gridCellAt(grid, 0, -1), gridCellAt(grid, 0, 0)]);
  expect(gridEndpoints(grid, gridEdgeAt(grid, 'v', 2, 0)!, 'cell')).toBeNull();
});

it('keeps an annotated board and its history intact on an unrepresentable change of tiling', () => {
  const store = load();
  const state = store.getState();
  state.setBoardRotation(25);
  const before = store.getState();
  before.setPreviewGrid({ rows: 2, cols: 2, gridType: 'hex' });
  expect(store.getState().previewGrid?.gridType).toBe('hex');
  expect(store.getState().previewTopology).toBeNull();
  expect(store.getState().previewState).toBeNull();
  before.resizeGrid({ gridType: 'hex', rows: 3 });
  const after = store.getState();
  expect(after.gridChangeBlocked).toBe(true);
  expect(after.grid).toBe(before.grid);
  expect(after.topology).toBe(before.topology);
  expect(after.puzzle).toBe(before.puzzle);
  after.undo();
  expect(store.getState().grid.boardRotation ?? 0).toBe(0);
  store.getState().redo();
  expect(store.getState().grid.boardRotation).toBe(25);
  store.getState().newPuzzle({ rows: 2, cols: 2, gridType: 'square' });
  expect(store.getState().gridChangeBlocked).toBe(false);
  store.getState().resizeGrid({ gridType: 'hex' });
  expect(store.getState().grid.gridType).toBe('hex');
  store.getState().undo();
  expect(store.getState().grid.gridType).toBe('square');
});
