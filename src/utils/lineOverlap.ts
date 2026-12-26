import { algorithm } from '../algorithms/runtime.js';
import type { GridConfig, LineElement, LineGridPoint, LineGroup } from '../types';
import type { GridTopology } from './topology';
import { resolveLinePoints, type ResolvedBoardPoint } from './lineReferences';
import type { ResolveContext } from './pointResolver';

type Source = [appearance: number, endpoints: [number, number], legacy: boolean];
type Span = [record: number, endpoints: [number, number], extended: boolean];
type Merge = { line: Span; removed: number[] };

function eligible(line: LineElement, grouped: Set<string>) {
  return !line.boundaryClue && !line.isFree && !line.directed && !grouped.has(line.id) &&
    line.from !== undefined && line.to !== undefined;
}

// Appearance classes, annotation slots and typed point slots are local
// to this call. The kernel sees coordinates and indices, never IDs.
function projection(records: LineElement[], context: ResolveContext, grouped: Set<string>) {
  const byKind = new Map<LineGridPoint, Map<string, number>>();
  const anchors: ResolvedBoardPoint[] = [];
  const classes = new Map<string, number>();
  function anchor(point: ResolvedBoardPoint) {
    let scope = byKind.get(point.type);
    if (!scope) byKind.set(point.type, scope = new Map());
    const found = scope.get(point.id);
    if (found !== undefined) return found;
    const slot = anchors.length;
    anchors.push(point);
    scope.set(point.id, slot);
    return slot;
  }
  const lines = records.map((line): Source | null => {
    if (!eligible(line, grouped)) return null;
    const points = resolveLinePoints(line, context);
    if (!points || !points.every(({ position: p }) => Number.isFinite(p.x) && Number.isFinite(p.y))) return null;
    const target = line.lineTarget ?? (points.every(p => p.type === 'vertex') ? 'edge' : 'cell');
    const key = JSON.stringify([line.layer, target, line.color, line.style, line.thickness]);
    const group = classes.get(key) ?? classes.size;
    classes.set(key, group);
    return [group, [anchor(points[0]), anchor(points[1])], !line.fromType && !line.toType];
  });
  const data = { points: anchors.map(({ position }) => [position.x, position.y]), lines };

  function materialize([record, [a,b], extended]: Span) {
    const line = records[record], from = anchors[a], to = anchors[b];
    if (!line || !lines[record] || !from || !to) return null;
    if (!extended) return line;
    const replacement = { ...line, from: from.id, to: to.id, fromType: from.type, toType: to.type };
    // The extended segment no longer represents the original single edge.
    delete replacement.edgeId;
    return replacement;
  }
  return { data, materialize };
}

/** Union positive-length overlaps only. Touching strokes and semantic line groups stay separate. */
export function mergeLineOverlaps(
  incoming: LineElement, lines: Record<string, LineElement>,
  grid: GridConfig, topology: GridTopology | null, groups: Record<string, LineGroup> = {}, useTopology = !!topology,
): { line: LineElement; removed: LineElement[] } {
  const unchanged = { line: incoming, removed: [] };
  const grouped = new Set(Object.values(groups).flatMap(g => g.lineIds));
  if (!eligible(incoming, grouped) || Object.hasOwn(lines, incoming.id)) return unchanged;
  const records = [incoming];
  for (const [id, line] of Object.entries(lines)) {
    if (id !== line.id) return unchanged;
    if (line.layer === incoming.layer && line.style === incoming.style &&
        line.thickness === incoming.thickness && line.color === incoming.color && eligible(line, grouped))
      records.push(line);
  }
  if (records.length < 2) return unchanged;
  const { data, materialize } = projection(records, { grid, topology, useTopology }, grouped);
  if (!data.lines[0]) return unchanged;
  const result = algorithm<Merge>({ segments: { merge: data } });
  if (!result?.removed.length) return unchanged;
  const line = materialize(result.line);
  if (!line || result.removed.some(i => !i || !data.lines[i])) return unchanged;
  return { line, removed: result.removed.map(i => records[i]) };
}

/** Repair legacy overlap in one request. Keep unprojectable, grouped,
 * directed and freehand records at their original positions. */
export function normalizeLineOverlaps(lines: Record<string, LineElement>, grid: GridConfig, topology: GridTopology | null,
  groups: Record<string, LineGroup> = {}, useTopology = !!topology) {
  const records = Object.values(lines);
  if (records.length < 2 || Object.entries(lines).some(([id,line]) => line.id !== id)) return lines;
  const grouped = new Set(Object.values(groups).flatMap(g => g.lineIds));
  const { data, materialize } = projection(records, { grid, topology, useTopology }, grouped);
  if (!data.lines.some(Boolean)) return lines;
  const result = algorithm<(Span | null)[]>({ segments: { normalize: data } });
  if (!result || result.length !== records.length) return lines;
  const output = new Map<string, LineElement>();
  for (const [slot, span] of result.entries()) {
    if (!span && data.lines[slot]) continue;
    const line = span ? materialize(span) : records[slot];
    if (!line || output.has(line.id)) return lines;
    output.set(line.id, line);
  }
  return Object.fromEntries(output);
}
