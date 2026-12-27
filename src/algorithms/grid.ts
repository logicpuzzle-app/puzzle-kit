import type { GridConfig, GridPointType, Point } from '../types/index.js';
import { triangleColumns } from '../utils/triangleLayout.js';
import { gridSample } from './runtime.js';

// Keep operation numbers local to the WASM boundary. A result is a position,
// never an ID. Topology tools use the separate, incidence-aware hit queries.
const modes = {
  cell: 0, margin: 1, vertex: 2, edge: 3, bounds: 4,
  snapCell: 5, snapVertex: 6, snapH: 7, snapV: 8, adjacent: 9, diagonal: 10,
  hex: 11, hexShift: 12, triangle: 13, triangleShift: 14, pyramid: 15,
  hexFrame: 16, triangleFrame: 17, pyramidFrame: 18,
} as const;

type Mode = keyof typeof modes;
const snapping: Record<GridPointType, Mode> = {
  cell: 'snapCell', vertex: 'snapVertex', 'edge-h': 'snapH', 'edge-v': 'snapV',
};

function query(grid: GridConfig, mode: Mode, point: Point, radius = 0, cols = grid.cols) {
  const { rows, cellSize, outerPadding, marginTop = 0, marginRight = 0, marginBottom = 0, marginLeft = 0 } = grid;
  return gridSample(modes[mode], point.x, point.y, radius,
    [rows, cols, cellSize, outerPadding, marginTop, marginRight, marginBottom, marginLeft],
    mode === 'hexFrame' || mode === 'triangleFrame' || mode === 'pyramidFrame' ? 'pair' : 'slots');
}

export function gridLocation(grid: GridConfig, mode: 'cell' | 'margin' | 'vertex', point: Point, radius = 0) {
  const pos = query(grid, mode, point, radius);
  return pos?.length === 2 ? { row: pos[0], col: pos[1] } : null;
}

type Shape = 'hex' | 'triangle' | 'pyramid';

function queryShape(grid: GridConfig, shape: Shape, point: Point, frame: boolean) {
  if (shape === 'pyramid') {
    return query(grid, frame ? 'pyramidFrame' : 'pyramid', point, 0, grid.rows);
  }
  const phase = (shape === 'hex' ? grid.hexRowOffset : grid.trianglePhase) ?? 0;
  if (phase !== 0 && phase !== 1) return null;
  if (shape === 'hex') {
    return query(grid, frame ? 'hexFrame' : phase ? 'hexShift' : 'hex', point);
  }
  const unit = grid.triangleColumnUnit ?? 'pair';
  if ((unit !== 'pair' && unit !== 'cell') || !Number.isInteger(grid.cols)) return null;
  return query(grid, frame ? 'triangleFrame' : phase ? 'triangleShift' : 'triangle',
    point, 0, triangleColumns(grid, 'pair'));
}

export function shapedDimensions(grid: GridConfig, shape: Shape) {
  const frame = queryShape(grid, shape, { x: grid.outerPadding, y: grid.outerPadding }, true);
  return frame?.length === 3 ? { width: frame[0], height: frame[1] } : { width: 0, height: 0 };
}

export function shapedLocation(grid: GridConfig, shape: Shape, point: Point) {
  const pos = queryShape(grid, shape, point, false);
  return pos?.length === 2 ? { row: pos[0], col: pos[1] } : null;
}

export function edgeLocation(grid: GridConfig, point: Point, radius: number) {
  const pos = query(grid, 'edge', point, radius);
  if (pos?.length !== 3 || (pos[2] !== 0 && pos[2] !== 1)) return null;
  const type = pos[2] === 1 ? 'v' as const : 'h' as const;
  return { type, row: pos[0], col: pos[1] };
}

export function withinFrame(grid: GridConfig, point: Point) {
  const shape = grid.gridType;
  if (shape === 'hex' || shape === 'triangle' || shape === 'pyramid') {
    return queryShape(grid, shape, point, true)?.[2] === 1;
  }
  return query(grid, 'bounds', point)?.[0] === 1;
}

export function snapPosition(grid: GridConfig, kind: GridPointType, point: Point) {
  if (!Object.hasOwn(snapping, kind)) return null;
  const pos = query(grid, snapping[kind], point);
  return pos?.length === 2 ? { row: pos[0], col: pos[1] } : null;
}

export function gridNeighbors(grid: GridConfig, mode: 'adjacent' | 'diagonal', row: number, col: number) {
  const pairs = query(grid, mode, { x: col, y: row });
  const result: { row: number; col: number }[] = [];
  if (pairs && pairs.length % 2 === 0) {
    for (let i = 0; i < pairs.length; i += 2) result.push({ row: pairs[i], col: pairs[i + 1] });
  }
  return result;
}

// The input array is at most one independently resolved point per kind.
// Its order expresses tie priority. IDs and kinds stay in the caller.
const targetModes = { inclusive: 0, exclusive: 1, single: 2, half: 3, mixed: 4 } as const;
export function orderedTarget<T extends { position: Point }>(
  at: Point, candidates: readonly T[], radius: number, mode: keyof typeof targetModes,
) {
  if (!candidates.length || candidates.length > 3) return null;
  const fields = [candidates.length, targetModes[mode], 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < candidates.length; i++) {
    fields[2 + i * 2] = candidates[i].position.x;
    fields[3 + i * 2] = candidates[i].position.y;
  }
  const result = gridSample(19, at.x, at.y, radius, fields, 'pair');
  if (result?.length !== 2 || !Number.isInteger(result[0]) || result[1] < 0) return null;
  const target = candidates[result[0]];
  return target ? { target, distance: result[1] } : null;
}
