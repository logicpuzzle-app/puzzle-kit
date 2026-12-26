import { algorithm } from '../algorithms/runtime.js';
import { slots } from '../algorithms/slots.js';
import type { GridTopology } from './gridTopology';
import type { LineDirection, LineGridPoint, Point } from '../types';
import type { BoardPointRef } from './lineReferences';
import { sameBoardPoint } from './lineReferences.js';
import { directions } from './gridPath.js';

function uniqueKind(topology: GridTopology, id: string): LineGridPoint | null {
  const kinds: LineGridPoint[] = [];
  if (topology.cells.has(id)) kinds.push('cell');
  if (topology.vertices.has(id)) kinds.push('vertex');
  if (topology.edges.has(id)) kinds.push('edge');
  return kinds.length === 1 ? kinds[0] : null;
}

const xy = (p: Point | undefined) => p && [p.x, p.y];

/** Resolve only the one-hop incidence lists of this stroke. In particular
 * a drag between adjacent cells does not serialize the entire board. */
function touches(t: GridTopology, path: readonly BoardPointRef[], allowed: LineDirection[], half: boolean) {
  function index(collection: ReadonlyMap<string, { id: string }>) {
    const seen = new Map<string, number>();
    return (id: string) => {
      if (collection.get(id)?.id !== id) return null;
      if (!seen.has(id)) seen.set(id, seen.size);
      return seen.get(id);
    };
  }
  const cell = index(t.cells), vertex = index(t.vertices), edge = index(t.edges);
  const nodes = [];
  for (const { type, id } of path) {
    // An unresolved link enters the typed Rust request as null, which
    // rejects the entire stroke. Never drop it from an incidence list.
    if (type === 'cell') {
      const c = t.cells.get(id);
      if (!c) return false;
      nodes.push({ cell: { slot: cell(id), neighbors: c.adjacentCells.map(cell),
        vertices: c.boundaryVertices.map(vertex), edges: c.boundaryEdges.map(edge) } });
    } else if (type === 'vertex') {
      const v = t.vertices.get(id);
      if (!v) return false;
      nodes.push({ vertex: { slot: vertex(id), neighbors: v.adjacentVertices.map(vertex),
        cells: v.adjacentCells.map(cell), edges: v.adjacentEdges.map(edge) } });
    } else if (type === 'edge') {
      const e = t.edges.get(id);
      if (!e) return false;
      const a = t.vertices.get(e.startVertex), b = t.vertices.get(e.endVertex);
      if (!a || !b) return false;
      nodes.push({ edge: { slot: edge(id), cells: e.adjacentCells.map(cell),
        vertices: [vertex(e.startVertex), vertex(e.endVertex)], ends: [xy(a.position), xy(b.position)] } });
    } else return false;
  }
  return algorithm<boolean>({ touches: { nodes, directions: directions(allowed, half) } }) === true;
}

export function resolveTopologyPath(
  topology: GridTopology,
  fromId: string,
  toId: string,
  allowedDirections: LineDirection[],
  halfMode: boolean,
  fromType?: LineGridPoint,
  toType?: LineGridPoint,
): string[] | null {
  const a = fromType ?? uniqueKind(topology, fromId), b = toType ?? uniqueKind(topology, toId);
  if (!a || !b) return null;
  const step = [{ id: fromId, type: a }, { id: toId, type: b }];
  return touches(topology, step, allowedDirections, halfMode) ? [toId] : null;
}

/** Keep the kind throughout interpolation. The Rust kernel projects
 * existing positions, then checks every step on the same topology. */
export function resolveTopologyPointPath(
  topology: GridTopology, from: BoardPointRef, to: BoardPointRef,
  allowed: LineDirection[], halfMode: boolean,
): BoardPointRef[] | null {
  if (sameBoardPoint(from, to)) return null;
  if (touches(topology, [from, to], allowed, halfMode)) return [to];
  if (from.type !== to.type) return null;
  const positions = new Map<string, Point>();
  if (from.type === 'cell') {
    for (const [id, c] of topology.cells) if (!c.outboard) positions.set(id, c.center);
  } else if (from.type === 'vertex') {
    for (const [id, v] of topology.vertices) positions.set(id, v.position);
  } else if (from.type === 'edge') {
    for (const [id, e] of topology.edges) positions.set(id, e.midpoint);
  }
  const scope = slots(positions.keys());
  if (!scope || !scope.byId.has(from.id) || !scope.byId.has(to.id)) return null;
  const indices = algorithm<number[]>({ collinear: {
    from: scope.byId.get(from.id), to: scope.byId.get(to.id), points: Array.from(positions.values(), xy),
  } });
  const ids = indices && scope.resolve(indices);
  if (!ids || ids.length < 2 || ids.at(-1) !== to.id) return null;
  const path = ids.map(id => ({ id, type: from.type }));
  return touches(topology, [from, ...path], allowed, halfMode) ? path : null;
}
