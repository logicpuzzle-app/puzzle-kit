import type { GridConfig, LineElement, LineGroup } from '../types';
import type { GridTopology } from './topology';
import { resolveLinePoints, type ResolvedBoardPoint } from './lineReferences';

/** Union positive-length overlaps only. Touching strokes and semantic line groups stay separate. */
export function mergeLineOverlaps(
  incoming: LineElement, lines: Record<string, LineElement>,
  grid: GridConfig, topology: GridTopology | null, groups: Record<string, LineGroup> = {}, useTopology = !!topology,
): { line: LineElement; removed: LineElement[] } {
  const grouped = new Set(Object.values(groups).flatMap(g => g.lineIds));
  const eligible = (line: LineElement) => !line.boundaryClue && !line.isFree && !line.directed && !grouped.has(line.id) && !!line.from && !!line.to;
  if (!eligible(incoming)) return { line: incoming, removed: [] };
  const context = { grid, topology, useTopology };
  const points = resolveLinePoints(incoming, context);
  if (!points) return { line: incoming, removed: [] };
  const [startRef, endRef] = points;
  const start = startRef.position, end = endRef.position;
  const dx = end.x - start.x, dy = end.y - start.y, length = Math.hypot(dx, dy);
  if (length < 1e-6) return { line: incoming, removed: [] };
  const project = (p: { x: number; y: number }) => ((p.x - start.x) * dx + (p.y - start.y) * dy) / length;
  const onLine = (p: { x: number; y: number }) => Math.abs((p.x - start.x) * dy - (p.y - start.y) * dx) / length < 1e-6;
  const target = (line: LineElement) => line.lineTarget ?? (resolveLinePoints(line, context)?.every(p => p.type === 'vertex') ? 'edge' : 'cell');
  let low = 0, high = length;
  let from: ResolvedBoardPoint = startRef, to: ResolvedBoardPoint = endRef;
  const removed: LineElement[] = [];
  const remaining = Object.values(lines).filter(line => eligible(line) && line.layer === incoming.layer &&
    target(line) === target(incoming) && line.color === incoming.color && line.style === incoming.style && line.thickness === incoming.thickness);
  let changed = true;
  while (changed) {
    changed = false;
    for (const line of remaining) {
      if (removed.includes(line)) continue;
      const pair = resolveLinePoints(line, context);
      if (!pair) continue;
      const [ar, br] = pair, a = ar.position, b = br.position;
      if (!onLine(a) || !onLine(b)) continue;
      const pa = project(a), pb = project(b), min = Math.min(pa, pb), max = Math.max(pa, pb);
      if (Math.min(high, max) - Math.max(low, min) <= 1e-6) continue;
      removed.push(line);changed = true;
      if (min < low) { low = min;from = pa < pb ? ar : br; }
      if (max > high) { high = max;to = pa < pb ? br : ar; }
    }
  }
  if (!removed.length) return { line: incoming, removed };
  // Reuse the complete existing segment (and its topology ID) for contained redraws.
  for (const line of removed) {
    const [ar, br] = resolveLinePoints(line, context)!;
    const a = ar.position, b = br.position;
    if (Math.abs(Math.min(project(a), project(b)) - low) < 1e-6 && Math.abs(Math.max(project(a), project(b)) - high) < 1e-6) return { line, removed };
  }
  if (low === 0 && high === length) return { line: incoming, removed };
  // Keep the orientation of the original stroke when extending an
  // undirected legacy segment. Key order has no geometric meaning.
  if (!incoming.fromType && !incoming.toType) {
    const [a, b] = resolveLinePoints(removed[0], context)!;
    if (project(a.position) > project(b.position)) [from, to] = [to, from];
  }
  const extended = { ...incoming, from: from.id, to: to.id, fromType: from.type, toType: to.type };
  // A new span cannot retain the single-edge reference of its source.
  delete extended.edgeId;
  return { line: extended, removed };
}

/** Repair legacy overlap on load without changing grouped/directed/freehand records. */
export function normalizeLineOverlaps(lines: Record<string, LineElement>, grid: GridConfig, topology: GridTopology | null, groups: Record<string, LineGroup> = {}, useTopology = !!topology) {
  const normalized: Record<string, LineElement> = {};
  for (const line of Object.values(lines)) {
    const merged = mergeLineOverlaps(line, normalized, grid, topology, groups, useTopology);
    merged.removed.forEach(previous => delete normalized[previous.id]);
    normalized[merged.line.id] = merged.line;
  }
  return normalized;
}
