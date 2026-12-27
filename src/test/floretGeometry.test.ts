import { expect, it } from 'vitest';
import { createPuzzleStore } from '../store/puzzleStore';
import { floretPentagonalGridToTopology as floret } from '../utils/topology/duals/floretPentagonal';
import legacy from '../../e2e/fixtures/legacy-icon-floret-pentagonal.json';

const grid = { ...createPuzzleStore().useStore.getState().grid,
  gridType: 'floret-pentagonal' as const, rows: 4, cols: 3, outerPadding: 2.5 };

it.each([[1,1,0.25],[1,5,66.625],[5,1,1],[4,3,40],[3,8,12.75],[9,9,40]])(
  'joins six pentagons per flower in a %i × %i patch', (rows, cols, cellSize) => {
    const { cells, edges, vertices } = floret({ ...grid, rows, cols, cellSize });
    expect(cells.size).toBe(6*rows*cols);
    expect(vertices.size - edges.size + cells.size).toBe(1);
    let flowers = 0;
    const atCenter = new Set<string>();
    for (const v of vertices.values()) {
      if (v.adjacentCells.length === 6) {
        flowers++;
        atCenter.add(v.id);
      } else if (v.adjacentEdges.some(id => edges.get(id)!.isBoundary)) {
        expect([1,2]).toContain(v.adjacentCells.length);
      } else expect(v.adjacentCells).toHaveLength(3);
    }
    expect(flowers).toBe(rows*cols);
    for (const cell of cells.values()) {
      expect(new Set(cell.boundaryEdges).size).toBe(5);
      expect(new Set(cell.boundaryVertices).size).toBe(5);
      expect(cell.boundaryVertices.filter(key => atCenter.has(key))).toHaveLength(1);
      let long = 0;
      const points = cell.boundaryVertices.map(id => vertices.get(id)!.position);
      for (let i = 0; i < 5; i++) {
        const a = points[i], b = points[(i+1)%5], c = points[(i+2)%5];
        const large = atCenter.has(cell.boundaryVertices[i]) || atCenter.has(cell.boundaryVertices[(i+1)%5]);
        expect(Math.hypot(b.x-a.x,b.y-a.y)).toBeCloseTo(cellSize*(large ? 2 : 1)/Math.sqrt(7), 9);
        expect((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x)).toBeGreaterThan(0);
        if (large) long++;
      }
      expect(long).toBe(2);
      for (const id of cell.adjacentCells) expect(cells.get(id)!.adjacentCells).toContain(cell.id);
    }
    const reached = new Set([cells.values().next().value!.id]);
    for (const id of reached) for (const other of cells.get(id)!.adjacentCells) reached.add(other);
    expect(reached.size).toBe(cells.size);
  });

it('omits a petal without renumbering nearby flowers and rejects collapsed polygons', () => {
  const board = floret(grid);
  const omit = [...board.cells.values()].reduce((a,b) => a.center.x < b.center.x ? a : b);
  const trimmed = floret({ ...grid, disabledCells: [omit.id, 'unrelated key'] });
  expect(trimmed.cells.size).toBe(board.cells.size-1);
  expect(trimmed.cells.has(omit.id)).toBe(false);
  for (const [id, cell] of trimmed.cells) {
    expect(cell.center).toEqual(board.cells.get(id)!.center);
    expect(cell.adjacentCells).not.toContain(omit.id);
  }
  for (const cellSize of [NaN, -1, 0, 1e-6]) expect(() => floret({ ...grid, cellSize })).toThrow(RangeError);
  expect(() => floret({ ...grid, rows: 2.5 })).toThrow(RangeError);
});

it('restores the six-sided 1.0.0 petals only for old documents and their snapshots', () => {
  const store = createPuzzleStore().useStore;
  let file = JSON.stringify(legacy);
  for (let pass = 0; pass < 2; pass++) {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const { topology, puzzle } = store.getState();
    expect(topology!.cells.size).toBe(486);
    expect(topology!.edges.size).toBe(2430);
    const problem = topology!.cells.get(Object.values(puzzle.problem.surfaces)[0].cellId)!;
    const answer = topology!.cells.get(Object.values(puzzle.answer.surfaces)[0].cellId)!;
    expect(problem.boundaryVertices).toHaveLength(6);
    expect(problem.center.x).toBeCloseTo(84.2508504286947, 9);
    expect(answer.boundaryVertices).toHaveLength(6);
    expect(answer.center.x).toBeCloseTo(47.87457478565265, 9);
    expect(answer.center.y).toBeCloseTo(75.6428686860039, 9);
    file = store.getState().exportPuzzle();
  }
});
