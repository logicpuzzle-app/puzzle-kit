import { expect, it, vi } from 'vitest';
import fixture from '../../e2e/fixtures/vertex-surfaces.json';
import { createPuzzleStore } from '../store/puzzleStore';
import {
  findNearestCellInTopology as cellAt,
  findNearestVertexInTopology as vertexAt,
  findNearestEdgeInTopology as edgeAt,
} from '../utils/topology/queries';
import { isPointInPolygon } from '../utils/topology/helpers';
import { inPolygon } from '../utils/topology/hit';

function board() {
  const state = createPuzzleStore().useStore;
  expect(state.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  return structuredClone(state.getState().topology!);
}

it('uses the current footprint first and tests the boundary with half-open rays', () => {
  const b = board();
  const c = b.cells.get('room/a')!;
  const polygon = c.boundaryVertices.map(id => b.vertices.get(id)!.position);
  expect(isPointInPolygon(c.center, polygon)).toBe(true);
  expect(cellAt(b, c.center, 0)).toBe(c);
  const right = b.cells.get('room/b')!;
  const wall = { x: (right.center.x + c.center.x) / 2, y: c.center.y };
  expect(cellAt(b, wall, 0)).toBe(right);
  expect(isPointInPolygon(wall, polygon)).toBe(false);
  expect(isPointInPolygon(wall, [])).toBe(false);
  expect(inPolygon(c.center, [{ x: Infinity, y: 2 }, ...polygon])).toBeNull();
});

it('resolves each kind separately even when their opaque keys collide', () => {
  const b = board();
  const c = b.cells.get('room/a')!;
  const v = b.vertices.get(c.boundaryVertices[0])!;
  const e = b.edges.get(c.boundaryEdges[0])!;
  const key = ' cell-99-99 ';
  const from = v.id;
  for (const other of b.cells.values())
    other.boundaryVertices = other.boundaryVertices.map(id => id === from ? key : id);
  for (const side of b.edges.values()) {
    if (side.startVertex === from) side.startVertex = key;
    if (side.endVertex === from) side.endVertex = key;
  }
  b.cells.delete(c.id); b.vertices.delete(v.id); b.edges.delete(e.id);
  c.id = v.id = e.id = key;
  b.cells.set(key, c); b.vertices.set(key, v); b.edges.set(key, e);
  expect(cellAt(b, c.center)).toBe(c);
  expect(vertexAt(b, v.position)).toBe(v);
  expect(edgeAt(b, e.midpoint)).toBe(e);
  const old = v.position;
  const moved = { x: -50.25, y: 0.125 };
  v.position = moved;
  expect(vertexAt(b, old, 0.01)).toBeNull();
  expect(vertexAt(b, moved, 0.01)).toBe(v);
  expect(vertexAt(b, moved, 0)).toBeNull();
  e.midpoint = moved;
  expect(edgeAt(b, moved, 0.01)).toBe(e);
  expect(edgeAt(b, moved, 0)).toBeNull();
});

it('never closes a broken polygon by skipping a corner or falls back to that center', () => {
  const b = board(), c = b.cells.get('room/a')!;
  const edge = b.edges.get(c.boundaryEdges[0])!;
  const vertex = b.vertices.get(edge.startVertex)!;
  const original = vertex.id;
  vertex.id = 'vertex-0-0';
  expect(cellAt(b, c.center)).toBeNull();
  expect(vertexAt(b, vertex.position)).toBeNull();
  expect(edgeAt(b, edge.midpoint)).toBeNull();
  b.vertices.delete(original);
  expect(cellAt(b, c.center)).toBeNull();
  expect(edgeAt(b, edge.midpoint)).toBeNull();
  vertex.id = original;
  b.vertices.set(original, vertex);
  expect(cellAt(b, c.center)).toBe(c);
  c.boundaryVertices[0] = 'vertex-0-0';
  expect(cellAt(b, c.center)).toBeNull();
});

it('requires a unique live target and does not leak earlier picks', () => {
  const b = board(), c = b.cells.get('room/a')!;
  const v = b.vertices.get(c.boundaryVertices[0])!, e = b.edges.get(c.boundaryEdges[0])!;
  const clone = 'new record';
  b.cells.set(clone, { ...c, id: clone });
  b.vertices.set(clone, { ...v, id: clone });
  b.edges.set(clone, { ...e, id: clone });
  expect(cellAt(b, c.center)).toBeNull();
  expect(vertexAt(b, v.position)).toBeNull();
  expect(edgeAt(b, e.midpoint)).toBeNull();
  b.cells.delete(clone); b.vertices.delete(clone); b.edges.delete(clone);
  expect(vertexAt(b, v.position)).toBe(v);
  expect(edgeAt(b, e.midpoint)).toBe(e);
  expect(cellAt(b, c.center)).toBe(c);
  expect(cellAt(b, c.center, NaN)).toBeNull();
  expect(vertexAt(b, { x: Infinity, y: 1 })).toBeNull();
  expect(edgeAt(b, e.midpoint, -1)).toBeNull();
  e.id = c.id = clone;
  expect(edgeAt(b, e.midpoint)).toBeNull();
  expect(cellAt(b, c.center)).toBeNull();
});

it('declines a pick or an interior decision when the module is blocked', async () => {
  const b = board(), c = b.cells.get('room/a')!;
  vi.resetModules();
  const { pickCell, inPolygon: contains } = await import('../utils/topology/hit');
  const ring = c.boundaryVertices.map(id => b.vertices.get(id)!.position);
  vi.stubGlobal('WebAssembly', undefined);
  try {
    expect(pickCell(b, c.center, 10)).toBeNull();
    expect(contains(c.center, ring)).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
  expect(pickCell(b, c.center, 10)).toBe(c);
});
