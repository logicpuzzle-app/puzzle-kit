import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { TopologyGrid, TopologyGridLines } from '../components/canvas/TopologyGrid';
import { topologyBlockEdges } from '../components/canvas/grid/blockLines';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import type { GridConfig } from '../types';
import { buildTopologyFromCells, squareGridToTopology } from '../utils/gridTopology';

function config(overrides: Partial<GridConfig> = {}): GridConfig {
  return { ...createPuzzleStore().useStore.getState().grid, rows: 4, cols: 6, gridType: 'square',
    gridStyle: 'sudoku', frameStyle: 'thick', showGrid: true, blockRows: 2, blockCols: 3, ...overrides };
}

it('keeps both renderers in sync when changing between 2×3 blocks and ordinary grid styles', () => {
  const store = createPuzzleStore().useStore;
  const grid = config();
  const topology = squareGridToTopology(grid);
  for (const Component of [TopologyGrid, TopologyGridLines]) {
    for (const gridStyle of ['sudoku', 'normal', 'thick', 'dashed', 'dots'] as const) {
      const svg = renderToStaticMarkup(<PuzzleStoreProvider store={store}>
        <svg><Component topology={topology} grid={{ ...grid, gridStyle }} /></svg>
      </PuzzleStoreProvider>);
      const layer = new DOMParser().parseFromString(svg, 'image/svg+xml');
      expect(layer.querySelector('parsererror')).toBeNull();
      const count = (width: number) => layer.querySelectorAll('line[stroke-width="' + width + '"]').length;
      expect(count(3)).toBe(gridStyle === 'sudoku' ? 10 : 0);
      if (gridStyle !== 'dots') {
        expect(count(4)).toBe(20);
        expect(count(gridStyle === 'thick' ? 2 : 1)).toBe(gridStyle === 'sudoku' ? 28 : 38);
      }
    }
  }
});

it('anchors dividers at the first playable cell and skips outboard cells', () => {
  const grid = config({ marginTop: 1, marginLeft: 2, marginRight: 1, marginBottom: 2 });
  const topology = squareGridToTopology(grid);
  const bold = topologyBlockEdges(grid, topology)!;
  expect(bold.size).toBe(10);
  for (const id of bold) {
    const edge = topology.edges.get(id)!;
    const [a, b] = edge.adjacentCells.map(key => topology.cells.get(key)!);
    expect(a.outboard || b.outboard).toBeFalsy();
    const rows = [a.index![0], b.index![0]].sort();
    const cols = [a.index![1], b.index![1]].sort();
    if (rows[0] !== rows[1]) expect(rows).toEqual([2, 3]);
    else expect(cols).toEqual([4, 5]);
  }
});

it('follows adjacency under deformation and arbitrary keys, including when an edge is reversed', () => {
  const grid = config({ rows: 2, cols: 2, blockRows: 1, blockCols: 2 });
  const point = (row: number, col: number) => ({ x: col * 50 + row * 7, y: row * 50 + col * 9 });
  const tile = (id: string, row: number, col: number) => ({
    id, index: [row, col] as [number, number],
    vertices: [point(row, col), point(row, col + 1), point(row + 1, col + 1), point(row + 1, col)],
  });
  const topology = buildTopologyFromCells([
    tile('42', 0, 1), tile('cell-0-0', 1, 0), tile('a|b', 1, 1), tile('cell-8-9', 0, 0),
  ], grid);
  for (const e of topology.edges.values()) {
    e.adjacentCells.reverse();
    e.direction = undefined;
    e.index = null;
  }
  const keys = topologyBlockEdges(grid, topology)!;
  const pairs = [...keys].map(key => new Set(topology.edges.get(key)!.adjacentCells));
  expect(pairs).toHaveLength(2);
  expect(pairs).toContainEqual(new Set(['42', 'a|b']));
  expect(pairs).toContainEqual(new Set(['cell-8-9', 'cell-0-0']));
  const cell = topology.cells.get('42')!;
  cell.index = [null, 1];
  expect(topologyBlockEdges(grid, topology)).toBeUndefined();
  cell.index = [1, 0];
  expect(topologyBlockEdges(grid, topology)).toBeUndefined();
});

it('limits dividers to square tilings, valid dimensions and actual shared edges', () => {
  const grid = config();
  const topology = squareGridToTopology(grid);
  expect(topologyBlockEdges({ ...grid, gridType: 'hex' }, topology)).toBeUndefined();
  expect(topologyBlockEdges({ ...grid, blockCols: 0 }, topology)?.size).toBe(6);
  expect(topologyBlockEdges({ ...grid, blockCols: 4, blockRows: 1.5 }, topology)?.size).toBe(0);
  const [divider] = topologyBlockEdges(grid, topology)!;
  const extra = topology.edges.get(divider)!;
  topology.edges.set('other', { ...extra, id: 'other' });
  expect(topologyBlockEdges(grid, topology)?.size).toBe(10);
});
