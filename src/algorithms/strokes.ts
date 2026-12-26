import type { Direction } from '../constraints/validators/core';
import type { RectangularBoard } from '../constraints/helpers/rectangularBoard';
import type { Index } from '../utils/topology';
import { algorithm } from './runtime.js';
import { slots } from './slots.js';

export type Endpoints = readonly [string, string];
type Geometry = 'centers' | 'vertices' | RectangularBoard;
type Junction = [number, Direction[], 'straight' | 'curve' | 'other'];
type Trace = { paths: number[][]; junctions: Junction[] };

function positions(board: RectangularBoard) {
  return new Map(Array.from(board.cells, ([id, { row, col }]) => [id, [row, col] as Index]));
}

/** All endpoints use a single point scope. A wall's incident cells refer to
 * a second scope even if their IDs also occur among the vertices. */
export function traceStrokes(
  geometry: Geometry,
  index: ReadonlyMap<string, Index | undefined>,
  links: readonly Endpoints[],
  lines: readonly Endpoints[],
  incident?: readonly string[][],
) {
  const scope = slots(index.keys());
  if (!scope) return null;
  const points = scope.ids.map(id => {
    const pos = index.get(id);
    return pos?.length === 2 && pos.every(Number.isSafeInteger) ? pos : null;
  });
  const endpoints = ([from, to]: Endpoints) => [scope.byId.get(from), scope.byId.get(to)];
  const request = { points, edges: links.map(endpoints), lines: lines.map(endpoints) };
  let mode: string | { boundary: { cells: Index[]; sides: (number | undefined)[][] } };
  if (typeof geometry === 'string') mode = geometry;
  else {
    if (!incident || incident.length !== links.length) return null;
    const cells = positions(geometry);
    const cellScope = slots(cells.keys());
    if (!cellScope) return null;
    const sides = incident.map(ids => ids.map(id => cellScope.byId.get(id)));
    mode = { boundary: { cells: [...cells.values()], sides } };
  }
  // Unresolved references in typed slot arrays cannot deserialize in Rust.
  const result = algorithm<Trace>({ strokes: { ...request, geometry: mode } });
  if (!result || result.paths.length !== lines.length) return null;
  const info = new Map<string, { directions: Direction[]; isStraight: boolean; isCurve: boolean }>();
  for (const [slot, directions, shape] of result.junctions) {
    const id = scope.ids[slot];
    if (id === undefined || info.has(id)) return null;
    info.set(id, { directions, isStraight: shape === 'straight', isCurve: shape === 'curve' });
  }
  return { paths: result.paths, info };
}

export function traceCenters(board: RectangularBoard, links: readonly Endpoints[], lines: readonly Endpoints[]) {
  return traceStrokes('centers', positions(board), links, lines);
}
