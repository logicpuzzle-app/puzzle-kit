import { expect, it } from 'vitest';
import { createPuzzleStore } from '../store/puzzleStore';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { resolveGridIdToPosition, resolveVertexId, buildEdgeGridToTopologyMap, buildVertexGridToTopologyMap } from '../utils/gridIds';

function load() {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  return store;
}
it('keeps Grid compatibility separate from Topology and resolves only by unique incidence', () => {
  const { grid, topology } = load().getState();
  expect(resolveGridIdToPosition('a|b', grid, topology)).toBeNull();
  expect(resolveGridIdToPosition('cell-1-1', grid, topology)).toBeNull();
  expect(resolveVertexId('vertex-0-0', grid, topology)).toBeNull();
  expect(resolveVertexId('a|b', grid, topology)?.position).toEqual({ x: 20, y: 20 });
  expect(resolveGridIdToPosition('cell-1-1', grid)).toEqual({ x: 116, y: 116 });
  expect(buildEdgeGridToTopologyMap(topology!, grid).get('edge-h-0-0')?.id).toBe('a|b');
  const graph = { ...topology!, vertices: new Map(topology!.vertices) };
  graph.vertices.set('clone', { ...graph.vertices.get('a|b')!, id: 'clone' });
  expect(buildVertexGridToTopologyMap(graph, grid).has('vertex-0-0')).toBe(false);
  expect(buildEdgeGridToTopologyMap(graph, grid).has('edge-h-0-0')).toBe(false);
});
