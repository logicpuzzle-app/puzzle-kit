import { expect, it } from 'vitest';
import { createPuzzleStore } from '../store/puzzleStore';
import { cairoPentagonalGridToTopology as cairo } from '../utils/topology/duals/cairoPentagonal';

const grid = { ...createPuzzleStore().useStore.getState().grid,
  rows: 2, cols: 3, gridType: 'cairo' as const, outerPadding: 0 };

it.each([0.12, 0.25, 1, 40, 66.625])('shares all Cairo seams at size %s', cellSize => {
  const board = cairo({ ...grid, cellSize });
  expect(board.cells.size).toBe(24);
  expect(board.vertices.size).toBe(52);
  expect(board.edges.size).toBe(75);
  for (const cell of board.cells.values()) {
    expect(new Set(cell.boundaryVertices).size).toBe(5);
    expect(new Set(cell.boundaryEdges).size).toBe(5);
    cell.boundaryEdges.forEach((id, i) => {
      const edge = board.edges.get(id)!;
      expect(edge.adjacentCells).toContain(cell.id);
      expect(edge.isBoundary).toBe(edge.adjacentCells.length === 1);
      expect(new Set([edge.startVertex, edge.endVertex])).toEqual(
        new Set([cell.boundaryVertices[i], cell.boundaryVertices[(i+1)%5]]));
      for (const other of edge.adjacentCells) {
        if (other !== cell.id) expect(cell.adjacentCells).toContain(other);
      }
    });
  }
});

it('omits disabled cells after ordering and keeps the old subpixel positions', () => {
  const config = { ...grid, rows: 1, cols: 1, cellSize: 0.25 };
  const original = cairo(config);
  const first = [...original.cells.values()].find(c => c.index?.[0] === 0 && c.index[1] === 0)!;
  expect(original.vertices.get(first.boundaryVertices[0])!.position).toEqual({ x: 0.2957531754730548, y: 0 });
  const trimmed = cairo({ ...config, disabledCells: [first.id, 'cell-88-42'] });
  expect(trimmed.cells.has(first.id)).toBe(false);
  expect(trimmed.cells.size).toBe(3);
  for (const [id, cell] of trimmed.cells) {
    expect(cell.center).toEqual(original.cells.get(id)!.center);
    expect(cell.index).toEqual(original.cells.get(id)!.index);
    expect(cell.adjacentCells).not.toContain(first.id);
  }
  for (const cellSize of [NaN, -1, 0, 0.000001]) expect(() => cairo({ ...config, cellSize })).toThrow(RangeError);
  expect(() => cairo({ ...config, rows: 0.5 })).toThrow(RangeError);
});

it('uses native Cairo references on import, history and reload, even when cell and vertex keys match', () => {
  const store = createPuzzleStore().useStore;
  store.getState().setGrid(grid);
  const initial = store.getState().topology!;
  const cell = [...initial.cells.values()].find(c => c.index?.[0] === 2 && c.index[1] === 3)!;
  const corner = cell.boundaryVertices[0];
  const alias = ' 角|Café ';
  const file = store.getState().exportPuzzle()
    .replaceAll(JSON.stringify(cell.id), JSON.stringify(alias))
    .replaceAll(JSON.stringify(corner), JSON.stringify(alias));
  expect(store.getState().importPuzzle(file)).toBe(true);
  const board = store.getState().topology!;
  expect(board.cells.get(alias)!.center).toEqual(cell.center);
  expect(board.vertices.get(alias)!.position).toEqual(initial.vertices.get(corner)!.position);
  expect(board.cells.has(cell.id)).toBe(false);
  store.getState().addSurface({ layer: 'answer', color: '#ff0000', cellId: alias });
  store.getState().undo();
  expect(store.getState().puzzle.answer.surfaces).toEqual({});
  store.getState().redo();
  expect(store.getState().importPuzzle(store.getState().exportPuzzle())).toBe(true);
  expect(Object.values(store.getState().puzzle.answer.surfaces).map(s => s.cellId)).toEqual([alias]);
  expect(store.getState().topology!.cells.get(alias)!.boundaryVertices).toContain(alias);
});
