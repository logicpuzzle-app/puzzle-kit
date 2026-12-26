import { algorithm } from '../algorithms/runtime.js';
import type { LineElement, LineGroup, LineGridPoint, Point } from '../types';
import type { BoardPointRef } from './lineReferences';

export interface LineWithPosition {
  line: LineElement;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  midpoint: Point | null;
  /** Current resolved endpoints, including lines stored as a single edge. */
  anchors?: readonly [BoardPointRef, BoardPointRef];
}

export interface MergedLineChain {
  lines: LineWithPosition[];
  points: Point[];
}

export interface OrderedChain {
  lineIds: string[];
  lineDirections: boolean[];
  startPoint: Point;
  endPoint: Point;
}

export interface SplitChainResult {
  before: OrderedChain | null;
  after: OrderedChain | null;
}

type XY = [number, number];
type Mode = 'normalize' | 'existing' | 'endpoint' | 'midpoint' | 'from';
type Stroke = [[XY, XY], [number, number] | null, boolean | null];
type Path = { steps: [number, boolean][]; start: XY; end: XY };
type Trace = { path: Path; ends: [XY, XY] | null; arrow: XY | null };
type Ends = { start: Point; end: Point };
const xy = ({ x, y }: Point): XY => [x, y];
const point = ([x, y]: XY): Point => ({ x, y });
const arrows = <T>(query: object) => algorithm<T>({ arrows: query });

function isKind(kind: unknown): kind is LineGridPoint {
  return kind === 'cell' || kind === 'edge' || kind === 'vertex';
}

/** Annotation slots and typed anchor slots have unrelated lifetimes. Neither
 * is persisted. Coordinates never substitute for missing board references. */
function project(lines: LineWithPosition[]) {
  const records = new Map<string, number>();
  const anchors = new Map<LineGridPoint | 'legacy', Map<string, number>>();
  let count = 0;
  const slot = (id: string, kind: LineGridPoint | 'legacy') => {
    let table = anchors.get(kind);
    if (!table) anchors.set(kind, table = new Map());
    if (!table.has(id)) table.set(id, count++);
    return table.get(id)!;
  };
  const strokes: Stroke[] = [];
  for (const { line, fromX, fromY, toX, toY, anchors: resolved } of lines) {
    if (typeof line.id !== 'string' || records.has(line.id)) return null;
    records.set(line.id, strokes.length);
    if (line.layer !== lines[0].line.layer ||
        (line.arrowDirection !== undefined && line.arrowDirection !== 'forward' && line.arrowDirection !== 'backward')) return null;
    if (!line.isFree && (line.fromType !== undefined || line.toType !== undefined) &&
        (!isKind(line.fromType) || !isKind(line.toType))) return null;
    let refs: [number, number] | null = null;
    if (resolved) {
      const [a, b] = resolved;
      if (line.isFree || !a || !b || !isKind(a.type) || !isKind(b.type) ||
          typeof a.id !== 'string' || typeof b.id !== 'string' ||
          (line.fromType && (a.type !== line.fromType || b.type !== line.toType)) ||
          ((line.fromType || line.edgeId === undefined) && (a.id !== line.from || b.id !== line.to))) return null;
      refs = [slot(a.id, a.type), slot(b.id, b.type)];
    } else if (!line.isFree && line.edgeId !== undefined) {
      return null;
    } else if (!line.isFree && (line.from !== undefined || line.to !== undefined || line.fromType || line.toType)) {
      if (typeof line.from !== 'string' || typeof line.to !== 'string' || !!line.fromType !== !!line.toType) return null;
      // The position-only public helper also accepts legacy endpoint pairs.
      // Keep them separate from all explicitly typed board points.
      refs = [slot(line.from, line.fromType ?? 'legacy'), slot(line.to, line.toType ?? 'legacy')];
    }
    strokes.push([[[fromX, fromY], [toX, toY]], refs,
      line.arrowDirection === undefined ? null : line.arrowDirection === 'forward']);
  }
  return { records, strokes };
}

export function pointsMatch(a: Point, b: Point, tolerance = 0.1) {
  return arrows<boolean>({ near: [xy(a), xy(b), tolerance] }) === true;
}

export function getLineDirection(fromX: number, fromY: number, toX: number, toY: number) {
  const [dx, dy] = arrows<XY>({ direction: [[fromX, fromY], [toX, toY]] }) ?? [0, 0];
  return { dx, dy };
}

export function areDirectionsCollinear(a: { dx: number; dy: number }, b: { dx: number; dy: number }, tolerance = 0.01) {
  return arrows<boolean>({ aligned: [[a.dx, a.dy], [b.dx, b.dy], tolerance] }) === true;
}

export function canMergeDirectedLines(a: LineWithPosition, b: LineWithPosition): 'head-to-tail' | null {
  if (a.line.color !== b.line.color || a.line.thickness !== b.line.thickness || a.line.style !== b.line.style ||
      a.line.directed !== b.line.directed || a.line.arrowDirection !== b.line.arrowDirection) return null;
  const pair = project([a, b]);
  return pair && arrows<boolean>({ join: pair.strokes }) ? 'head-to-tail' : null;
}

function trace(lines: LineWithPosition[], mode: Mode, at?: Point) {
  if (!lines.length) return null;
  const input = project(lines);
  return input && arrows<Trace>({ chain: { lines: input.strokes, mode, point: at && xy(at) } });
}

export function findChainEndpoints(lines: LineWithPosition[]): Ends | null {
  const ends = trace(lines, 'normalize')?.ends;
  return ends ? { start: point(ends[0]), end: point(ends[1]) } : null;
}

export function chooseArrowEndpoint(ends: Ends | null, lines: LineWithPosition[]): Point | null {
  if (!ends) return null;
  const current = trace(lines, 'normalize');
  if (!current?.ends || !current.arrow) return null;
  const [a, b] = current.ends;
  if (a[0] !== ends.start.x || a[1] !== ends.start.y || b[0] !== ends.end.x || b[1] !== ends.end.y) return null;
  return point(current.arrow);
}

function ordered(lines: LineWithPosition[], path?: Path | null): OrderedChain | null {
  if (!path) return null;
  return {
    lineIds: path.steps.map(([i]) => lines[i].line.id),
    lineDirections: path.steps.map(([, forward]) => forward),
    startPoint: point(path.start), endPoint: point(path.end),
  };
}

export function buildOrderedChain(lines: LineWithPosition[], startPoint: Point): OrderedChain {
  return ordered(lines, trace(lines, 'from', startPoint)?.path) ??
    { lineIds: [], lineDirections: [], startPoint, endPoint: startPoint };
}

export function normalizeChain(lines: LineWithPosition[], arrowEndPoint?: Point) {
  return ordered(lines, trace(lines, 'normalize', arrowEndPoint)?.path);
}

export function normalizeExistingChain(lines: LineWithPosition[]) {
  return ordered(lines, trace(lines, 'existing')?.path);
}

export function splitChain(chain: OrderedChain, splitAtLineId: string, lines: LineWithPosition[]): SplitChainResult {
  const input = project(lines);
  const at = input?.records.get(splitAtLineId);
  const empty = { before: null, after: null };
  if (!input || at === undefined || chain.lineIds.length !== lines.length || chain.lineDirections.length !== lines.length) return empty;
  const order = chain.lineIds.map((id, i) => [input.records.get(id), chain.lineDirections[i]]);
  const parts = arrows<[Path | null, Path | null]>({ split: {
    lines: input.strokes, order, at, bounds: [xy(chain.startPoint), xy(chain.endPoint)],
  } });
  return { before: ordered(lines, parts?.[0]), after: ordered(lines, parts?.[1]) };
}

export function getChainArrowDirections(chain: OrderedChain): Map<string, 'forward' | 'backward'> {
  return new Map(chain.lineIds.map((id, i) => [id, chain.lineDirections[i] ? 'forward' : 'backward']));
}

// Rendering uses the original coordinates (including isometric midpoints)
// in the traversal order and orientation returned by the kernel.
function polyline(lines: LineWithPosition[], path: Path): Point[] {
  const points = [point(path.start)];
  for (const [i, forward] of path.steps) {
    const { fromX, fromY, toX, toY, midpoint } = lines[i];
    if (midpoint) points.push(midpoint);
    points.push(forward ? { x: toX, y: toY } : { x: fromX, y: fromY });
  }
  return points;
}

export function buildChainFromEndpoint(lines: LineWithPosition[], start: Point) {
  const found = trace(lines, 'from', start);
  return found ? polyline(lines, found.path) : [start];
}

function single(stroke: LineWithPosition): MergedLineChain {
  const { line, fromX, fromY, toX, toY, midpoint } = stroke;
  const points = [{ x: fromX, y: fromY }, ...(midpoint ? [midpoint] : []), { x: toX, y: toY }];
  return { lines: [stroke], points: line.arrowDirection === 'backward' ? points.reverse() : points };
}

function merge(lines: LineWithPosition[], mode: 'midpoint' | 'endpoint'): MergedLineChain[] {
  if (mode === 'endpoint' && lines.length === 1) return [single(lines[0])];
  const path = trace(lines, mode)?.path;
  if (!path) return [];
  return [{ lines: mode === 'midpoint' ? path.steps.map(([i]) => lines[i]) : lines, points: polyline(lines, path) }];
}

export const mergeEndpointLines = (lines: LineWithPosition[]) => merge(lines, 'endpoint');
export const mergeMidpointLines = (lines: LineWithPosition[]) => merge(lines, 'midpoint');

export function mergeDirectedLines(lines: LineWithPosition[], lineGroups?: Record<string, LineGroup>): MergedLineChain[] {
  if (!lineGroups) return lines.map(single);
  const byId = new Map<string, LineWithPosition | null>();
  for (const l of lines) byId.set(l.line.id, byId.has(l.line.id) ? null : l);
  const chains: MergedLineChain[] = [];
  const used = new Set<string>();
  for (const [groupId, group] of Object.entries(lineGroups)) {
    if (group.id !== groupId || group.groupType !== 'arrow' || !group.lineIds.length) continue;
    const members: LineWithPosition[] = [];
    for (const id of group.lineIds) {
      const stroke = byId.get(id);
      if (!stroke || used.has(id) || stroke.line.layer !== group.layer) break;
      members.push(stroke);
    }
    // A stale group cannot connect its surviving members. Keep each
    // visible record as an individual stroke if no whole path exists.
    if (members.length !== group.lineIds.length) continue;
    const type = members[0].line.directed;
    const merged = merge(members, type === 'endpoint' || type === 'both' ? 'endpoint' : 'midpoint');
    if (!merged.length) continue;
    chains.push(...merged);
    for (const id of group.lineIds) used.add(id);
  }
  for (const l of lines) if (!used.has(l.line.id)) chains.push(single(l));
  return chains;
}

function grouped(lines: LineWithPosition[], collinear: boolean): string[][] {
  if (lines.length < 2) return [];
  const input = project(lines);
  const groups = input && arrows<number[][]>({ groups: { lines: input.strokes, collinear } });
  return (groups ?? []).map(group => group.map(i => lines[i].line.id));
}

export const areLinesConnected = (a: LineWithPosition, b: LineWithPosition) => grouped([a, b], false).length === 1;
export const areLinesCollinearConnected = (a: LineWithPosition, b: LineWithPosition) => grouped([a, b], true).length === 1;
export const groupLinesByConnectivity = (lines: LineWithPosition[]) => grouped(lines, false);
export const groupLinesByCollinearity = (lines: LineWithPosition[]) => grouped(lines, true);

/** Custom predicates belong to the host. Pass their accepted pairs as
 * request-local line slots to the same grouping kernel used by the editor. */
export function groupLinesByConnection(lines: LineWithPosition[],
  connectionCheck: (a: LineWithPosition, b: LineWithPosition) => boolean): string[][] {
  if (connectionCheck === areLinesConnected) return groupLinesByConnectivity(lines);
  if (connectionCheck === areLinesCollinearConnected) return groupLinesByCollinearity(lines);
  if (lines.length < 2 || lines.length > 262_144 || !project(lines)) return [];
  const links: [number, number][] = [];
  const flush = () => arrows<number[][]>({ custom: { count: lines.length, links } });
  const batch = Math.max(16_384, lines.length * 2);
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    if (!connectionCheck(lines[i], lines[j])) continue;
    links.push([i, j]);
    // Pass dense custom relations in batches. The kernel's components
    // can each be represented in the next batch by one star.
    if (links.length >= batch) {
      const components = flush();
      if (!components) return [];
      links.length = 0;
      for (const group of components) {
        for (let k = 1; k < group.length; k++) links.push([group[0], group[k]]);
      }
    }
  }
  const groups = flush();
  return (groups ?? []).map(group => group.map(i => lines[i].line.id));
}
