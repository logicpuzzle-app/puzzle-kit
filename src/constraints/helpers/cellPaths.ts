import { traceCenters, type Endpoints } from '../../algorithms/strokes.js';
import { samePair } from '../../utils/endpointPairs.js';
import { borders, type Lattice } from './lattice';
import type { LitsContext } from './litsBorders';

/** Resolve center-to-center segments by endpoint kind and incidence. A line
 * identified by both an edge and endpoints must describe the same segment. */
export function cellPaths(ctx: LitsContext, b: Lattice, double = false) {
  const segments = new Map<string, number>();
  const neighbors = new Map([...b.cells.keys()].map(key => [key, new Map<string, number>()]));
  const edges = borders(ctx, b, ctx.puzzle.problem);
  if (!edges) return null;
  const lines: Endpoints[] = [];
  const weights: number[] = [];
  for (const line of Object.values(ctx.puzzle.answer.lines)) {
    if (line.isFree || line.lineTarget === 'edge' || line.lineTarget === 'wall') continue;
    const weight = line.style === 'double' ? 2 : 1;
    if (!double && weight === 2) return null;
    if ((line.fromType !== undefined && line.fromType !== 'cell') ||
        (line.toType !== undefined && line.toType !== 'cell')) return null;
    let { from, to } = line;
    if (line.edgeId !== undefined) {
      const edge = edges.edges.get(line.edgeId);
      if (edge?.cells.length !== 2) return null;
      const [u, v] = edge.cells;
      if (from === undefined && to === undefined) { from = u; to = v; }
      else if (from === undefined || to === undefined || !samePair([u, v], [from, to])) return null;
    }
    if (from === undefined || to === undefined || from === to) return null;
    if (!line.lineTarget && (!line.fromType || !line.toType) && ctx.referenceMode !== 'grid' &&
        ctx.topology?.vertices.has(from) && ctx.topology.vertices.has(to)) return null;
    if (!b.cells.has(from) || !b.cells.has(to)) return null;
    lines.push([from, to]);
    weights.push(weight);
  }
  const shared = [...edges.between.values()];
  const links = shared.map(({ cells }): Endpoints => [cells[0], cells[1]]);
  const trace = traceCenters(b, links, lines);
  if (!trace) return null;
  for (const [i, path] of trace.paths.entries()) {
    const weight = weights[i];
    for (const slot of path) {
      const link = links[slot];
      if (!link) return null;
      const [a, c] = link;
      segments.set(shared[slot].id, weight);
      neighbors.get(a)!.set(c, weight);
      neighbors.get(c)!.set(a, weight);
    }
  }
  return { segments, neighbors, edges, info: trace.info };
}
