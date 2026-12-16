import { borders, pair, type Lattice } from './lattice';
import type { LitsContext } from './litsBorders';

/** Resolve center-to-center segments by endpoint kind and incidence. A line
 * identified by both an edge and endpoints must describe the same segment. */
export function cellPaths(ctx: LitsContext, b: Lattice, double = false) {
  const segments = new Map<string, number>();
  const neighbors = new Map([...b.cells.keys()].map(key => [key, new Map<string, number>()]));
  const edges = borders(ctx, b, ctx.puzzle.problem);
  if (!edges) return null;
  const add = (a: string, c: string, weight: number) => {
    const key = pair(a, c);
    if (!edges.between.has(key) || segments.has(key)) return false;
    segments.set(key, weight);
    neighbors.get(a)!.set(c, weight);
    neighbors.get(c)!.set(a, weight);
    return true;
  };
  for (const line of Object.values(ctx.puzzle.answer.lines)) {
    if (line.isFree || line.lineTarget === 'edge' || line.lineTarget === 'wall') continue;
    const weight = line.style === 'double' ? 2 : 1;
    if (!double && weight === 2) return null;
    if ((line.fromType && line.fromType !== 'cell') || (line.toType && line.toType !== 'cell')) return null;
    let { from, to } = line;
    if (line.edgeId !== undefined) {
      const edge = edges.edges.get(line.edgeId);
      if (edge?.cells.length !== 2) return null;
      const [u, v] = edge.cells;
      if (from === undefined && to === undefined) { from = u; to = v; }
      else if (from === undefined || to === undefined || pair(u, v) !== pair(from, to)) return null;
    }
    if (from === undefined || to === undefined || from === to) return null;
    if (!line.lineTarget && (!line.fromType || !line.toType) && ctx.referenceMode !== 'grid' &&
        ctx.topology?.vertices.has(from) && ctx.topology.vertices.has(to)) return null;
    const a = b.cells.get(from), c = b.cells.get(to);
    if (!a || !c || (a.row !== c.row && a.col !== c.col)) return null;
    const dr = Math.sign(c.row-a.row), dc = Math.sign(c.col-a.col);
    let current = a;
    while (current !== c) {
      const next = b.at(current.row+dr, current.col+dc);
      if (!next || !add(current.id, next.id, weight)) return null;
      current = next;
    }
  }
  return { segments, neighbors, edges };
}
