import { expect, it } from 'vitest';
import { buildTopologyFromCells, GridTopologyBuilder } from '../utils/topology/builder';
import { findCellByIndex, findVertexByIndex, getEdgeBetweenVertices, getSharedEdge } from '../utils/topology/queries';

function split() {
  // These cells have two common edge segments, including a midpoint.
  const left = { id: 'a,b', index: [0, 0] as [number, number],
    vertices: [{x:0,y:0}, {x:2,y:0}, {x:2,y:1}, {x:2,y:2}, {x:0,y:2}] };
  const right = { id: 'b', index: [0, 0] as [number, number],
    vertices: [{x:2,y:0}, {x:4,y:0}, {x:4,y:2}, {x:2,y:2}, {x:2,y:1}] };
  return buildTopologyFromCells([left, right]);
}
it('returns no unique occupant for split indices or shared multi-segment borders', () => {
  const board = split();
  expect(findCellByIndex(board, 0, 0)).toBeNull();
  expect(getSharedEdge(board, 'a,b', 'b')).toBeNull();
  expect(getSharedEdge(board, 'b', 'b')).toBeNull();
  const [a,b] = [...board.vertices.values()];
  a.index = b.index = [1,2];
  expect(findVertexByIndex(board, 1, 2)).toBeNull();
  b.index = [2,3];
  expect(findVertexByIndex(board, 1, 2)).toBe(a);
  expect(findVertexByIndex(board, 2, 3)).toBe(b);
});
it('does not choose one of two edges or silently overwrite a same-kind key', () => {
  const board = split();
  const [e] = [...board.edges.values()];
  expect(getEdgeBetweenVertices(board, e.startVertex, e.endVertex)).toBe(e.id);
  const other = { ...e, id: 'other' };
  board.edges.set(other.id, other);
  for (const v of [e.startVertex, e.endVertex]) board.vertices.get(v)!.adjacentEdges.push(other.id);
  expect(getEdgeBetweenVertices(board, e.startVertex, e.endVertex)).toBeNull();
  const builder = new GridTopologyBuilder();
  builder.addEdge(e);
  builder.addVertex({ ...board.vertices.get(e.startVertex)!, id: e.id });
  expect(() => builder.addEdge({ ...e })).toThrow();
});
