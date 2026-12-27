import { expect, it } from 'vitest';
import { createPuzzleStore } from '../store/puzzleStore';
import { snubTrihexagonalGridToTopology as snub } from '../utils/topology/tilings/snubTrihexagonal';
import legacy from '../../e2e/fixtures/legacy-icon-snub-trihexagonal.json';

const grid = { ...createPuzzleStore().useStore.getState().grid,
  gridType: 'snub-trihexagonal' as const, rows: 4, cols: 3, outerPadding: 2.5 };

it.each([[1,1,0.25],[1,5,66.625],[5,1,1],[4,3,40],[3,8,12.75],[9,9,40]])(
  'joins hexagons and triangles edge to edge on a %i × %i snub patch', (rows, cols, cellSize) => {
    const board = snub({ ...grid, rows, cols, cellSize });
    const { cells, edges, vertices } = board;
    expect(cells.size).toBe((3*rows-2)*(3*cols-2));
    expect(vertices.size).toBe(rows*cols*6);
    expect(vertices.size - edges.size + cells.size).toBe(1);
    let hexes = 0, interior = 0;
    for (const cell of cells.values()) {
      const n = cell.boundaryVertices.length;
      if (n === 6) hexes++; else expect(n).toBe(3);
      expect(new Set(cell.boundaryEdges).size).toBe(n);
      for (const id of cell.adjacentCells) expect(cells.get(id)!.adjacentCells).toContain(cell.id);
    }
    expect(hexes).toBe(rows*cols);
    for (const edge of edges.values()) {
      const a = vertices.get(edge.startVertex)!.position;
      const b = vertices.get(edge.endVertex)!.position;
      expect(Math.hypot(b.x-a.x,b.y-a.y)).toBeCloseTo(cellSize, 9);
      expect(edge.adjacentCells).toHaveLength(edge.isBoundary ? 1 : 2);
    }
    for (const v of vertices.values()) {
      const faces = v.adjacentCells.map(id => cells.get(id)!.boundaryVertices.length);
      expect(faces.filter(n => n === 6)).toHaveLength(1);
      if (!v.adjacentEdges.some(id => edges.get(id)!.isBoundary)) {
        expect(faces.filter(n => n === 3)).toHaveLength(4);
        interior++;
      }
    }
    if (rows > 1 && cols > 1) expect(interior).toBeGreaterThan(0);
    const reached = new Set([cells.values().next().value!.id]);
    for (const id of reached) for (const other of cells.get(id)!.adjacentCells) reached.add(other);
    expect(reached.size).toBe(cells.size);
  });

it('filters exclusions after allocating the full patch and rejects degenerate dimensions', () => {
  const board = snub(grid);
  const omit = [...board.cells.values()].find(c => c.index?.[0] === 2 && c.index[1] === 1 && c.boundaryEdges.length === 6)!;
  const trimmed = snub({ ...grid, disabledCells: [omit.id, 'unrelated key'] });
  expect(trimmed.cells.size).toBe(board.cells.size-1);
  expect(trimmed.cells.has(omit.id)).toBe(false);
  for (const [id, cell] of trimmed.cells) {
    expect(cell.center).toEqual(board.cells.get(id)!.center);
    expect(cell.adjacentCells).not.toContain(omit.id);
  }
  for (const cellSize of [NaN, -1, 0, 1e-6]) expect(() => snub({ ...grid, cellSize })).toThrow(RangeError);
  expect(() => snub({ ...grid, cols: 2.5 })).toThrow(RangeError);
});

it('keeps the original polygons of a 1.0.0 icon file through export and reopen', () => {
  const store = createPuzzleStore().useStore;
  let file = JSON.stringify(legacy);
  for (let pass = 0; pass < 2; pass++) {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const { topology, puzzle, useTopology } = store.getState();
    expect(useTopology).toBe(true);
    expect(topology!.cells.size).toBe(505);
    expect(topology!.edges.size).toBe(1546);
    const problem = topology!.cells.get(Object.values(puzzle.problem.surfaces)[0].cellId)!;
    const answer = topology!.cells.get(Object.values(puzzle.answer.surfaces)[0].cellId)!;
    expect(problem.boundaryVertices).toHaveLength(6);
    expect(problem.center.x).toBeCloseTo(100, 9);
    expect(answer.boundaryVertices).toHaveLength(3);
    expect(answer.center.x).toBeCloseTo(165.4653670707977, 9);
    expect(answer.center.y).toBeCloseTo(77.32213161944637, 9);
    file = store.getState().exportPuzzle();
  }
});

it.each(['snub-trihexagonal', 'floret-pentagonal'] as const)(
  'preserves opaque cell and vertex keys on %s through exclusion, history and reload', gridType => {
    const store = createPuzzleStore().useStore;
    store.getState().setGrid({ ...grid, gridType });
    const original = store.getState().topology!;
    const options = [...original.cells.values()].filter(c => c.index?.[0] === 1 && c.index[1] === 1 &&
      c.boundaryVertices.length === (gridType === 'snub-trihexagonal' ? 6 : 5));
    const right = Math.max(...options.map(c => c.center.x));
    const keep = options.find(c => c.center.x === right)!;
    const neighbor = original.cells.get(keep.adjacentCells[0])!;
    const corner = keep.boundaryVertices[0];
    const alias = ' cell-0 | Café ';
    const file = store.getState().exportPuzzle()
      .replaceAll(JSON.stringify(keep.id), JSON.stringify(alias))
      .replaceAll(JSON.stringify(corner), JSON.stringify(alias));
    expect(store.getState().importPuzzle(file)).toBe(true);
    store.getState().addSurface({ layer: 'answer', color: '#ff0000', cellId: alias });
    store.getState().setCellDisabled(neighbor.id, true, true);
    const check = (omitted: boolean) => {
      const { topology, puzzle } = store.getState();
      expect(topology!.cells.has(neighbor.id)).toBe(!omitted);
      expect(topology!.cells.get(alias)?.center).toEqual(keep.center);
      expect(topology!.vertices.get(alias)?.position).toEqual(original.vertices.get(corner)!.position);
      expect(topology!.cells.get(alias)?.boundaryVertices).toContain(alias);
      expect(Object.values(puzzle.answer.surfaces).map(s => s.cellId)).toEqual([alias]);
    };
    check(true);
    store.getState().undo();
    check(false);
    store.getState().redo();
    check(true);
    expect(store.getState().importPuzzle(store.getState().exportPuzzle())).toBe(true);
    check(true);
    store.getState().toggleCellDisabled(neighbor.id);
    check(false);
    store.getState().setGrid({ rows: grid.rows+1 });
    expect(store.getState().gridChangeBlocked).toBe(true);
    check(false);
  });
