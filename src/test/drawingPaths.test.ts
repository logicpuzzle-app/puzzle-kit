import { expect, it } from 'vitest';
import { createPuzzleStore } from '../store/puzzleStore';
import { gridEdgeAt, gridVertexAt } from '../utils/gridReferences';
import { gridPath, gridSite, snapVertices } from '../utils/gridPath';
import { resolveTopologyPath, resolveTopologyPointPath } from '../utils/topologyPath';
import { getConnectedRegion } from '../utils/topology/queries';
import fixture from '../../e2e/fixtures/line-opaque-board.json';
import mixed from '../../e2e/fixtures/slitherlink-opaque-board.json';

function setup(source: unknown = fixture) {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(source))).toBe(true);
  const { topology, grid } = store.getState();
  return { grid, t: topology! };
}

const cell = (id: string) => ({ type: 'cell' as const, id });

it('interpolates each drag against the current positions, not an earlier table of the same IDs', () => {
  const { t } = setup();
  const start = cell('cell-0-0'), end = cell('cell-99-99');
  const path = () => resolveTopologyPointPath(t, start, end, ['orthogonal'], false);
  expect(path()).toEqual([cell('cell-2-2'), end]);
  t.cells = new Map([...t.cells].reverse());
  const middle = t.cells.get('cell-2-2')!;
  const other = t.cells.get('opaque/β')!;
  const origin = { ...middle.center };
  expect(path()).toEqual([cell(middle.id), end]);
  middle.center.y += 3;
  expect(path()).toBeNull();
  middle.center = origin;
  other.center = { ...origin };
  expect(path()).toBeNull();
  other.center.y += 10;
  expect(path()).toEqual([cell(middle.id), end]);
  t.cells.delete(middle.id);
  expect(path()).toBeNull();
});

it('rejects mismatched, missing and one-sided incidences, including legacy-looking references', () => {
  for (const issue of ['stale', 'missing', 'asymmetric', 'repeated']) {
    const { t } = setup();
    const a = t.cells.get('cell-0-0')!, b = t.cells.get('cell-2-2')!;
    if (issue === 'stale') b.id = 'another id';
    if (issue === 'missing') a.boundaryEdges.push('edge-v-0-1');
    if (issue === 'asymmetric') b.adjacentCells = b.adjacentCells.filter(c => c !== a.id);
    if (issue === 'repeated') a.adjacentCells.push(b.id);
    expect(resolveTopologyPath(t, a.id, 'cell-2-2', ['orthogonal'], false, 'cell', 'cell')).toBeNull();
  }
});

it('allows three distinct kinds with identical keys only when typed, including half segments', () => {
  const { t } = setup(mixed);
  const link = (a: 'cell' | 'vertex', b: 'vertex' | 'edge', half: boolean) =>
    resolveTopologyPath(t, 'a|b', 'a|b', ['orthogonal', 'diagonal'], half, a, b);
  expect(resolveTopologyPath(t, 'a|b', 'a|b', ['diagonal'], true)).toBeNull();
  expect(link('cell', 'vertex', true)).toEqual(['a|b']);
  expect(link('vertex', 'edge', true)).toEqual(['a|b']);
  expect(link('cell', 'edge', true)).toEqual(['a|b']);
  expect(link('cell', 'edge', false)).toBeNull();
  t.vertices.delete('a|b');
  expect(link('vertex', 'edge', true)).toBeNull();
  expect(link('cell', 'edge', true)).toBeNull();
});

it('keeps a filtered connected region in seed order and never follows an absent link', () => {
  const { t } = setup();
  const allowed = new Set(['cell-0-0', 'cell-2-2', 'cell-99-99', ' 空白 ']);
  const result = getConnectedRegion(t, 'cell-99-99', c => allowed.has(c.id));
  expect([...result]).toEqual(['cell-99-99', 'cell-2-2', 'cell-0-0']);
  expect(getConnectedRegion(t, 'cell-0-0', () => false).size).toBe(0);
  expect(getConnectedRegion(t, 'cell-1-1').size).toBe(0);
  t.cells.get('cell-0-0')!.adjacentCells.push('cell-1-1');
  expect(getConnectedRegion(t, 'cell-0-0').size).toBe(0);
});

it('uses the current margin origin to address edges and keeps the dominant axis of the pointer', () => {
  const grid = { ...setup().grid, gridType: 'square' as const, rows: 3, cols: 4, marginLeft: 2, marginTop: 1 };
  const at = (row: number, col: number) => ({ id: gridVertexAt(grid, row, col)!, type: 'vertex' as const });
  const start = { ...at(1, 2), position: { x: 150, y: 70 } };
  expect(snapVertices(grid, start, at(3, 5), { x: 190, y: 110 }, ['orthogonal']))
    .toEqual([at(1,3), at(1,4), at(1,5)]);
  expect(snapVertices(grid, start, at(3, 5), { x: 190, y: 111 }, ['orthogonal']))
    .toEqual([at(2,2), at(3,2)]);
  expect(snapVertices(grid, start, at(3, 5), start.position, ['diagonal'])).toBeNull();
  expect(snapVertices(grid, start, at(3, 2), start.position, ['diagonal'])).toEqual([at(2,3), at(3,2)]);
  expect(snapVertices(grid, start, cell(start.id), start.position, ['orthogonal'])).toBeNull();
  const id = gridEdgeAt(grid, 'h', 0, 1)!;
  const side = gridSite(grid, id, 'edge')!;
  expect(side).toEqual({ row: -1, col: -1, type: 'edge-h' });
  expect(gridSite(grid, id, 'cell')).toBeNull();
  const corner = gridSite(grid, at(0,2).id, 'vertex')!;
  expect(gridPath(grid, corner, side, ['orthogonal'], true)).toEqual([id]);
  expect(gridPath(grid, corner, side, ['orthogonal'], false)).toBeNull();
});
