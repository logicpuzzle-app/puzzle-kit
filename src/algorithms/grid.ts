import type { GridConfig, GridPointType, Point } from '../types/index.js';
import { gridSample } from './runtime.js';

// Keep operation numbers local to the WASM boundary. A result is a position,
// never an ID. Topology tools use the separate, incidence-aware hit queries.
const modes = {
  cell: 0, margin: 1, vertex: 2, edge: 3, bounds: 4,
  snapCell: 5, snapVertex: 6, snapH: 7, snapV: 8, adjacent: 9, diagonal: 10,
} as const;

type Mode = keyof typeof modes;
const snapping: Record<GridPointType, Mode> = {
  cell: 'snapCell', vertex: 'snapVertex', 'edge-h': 'snapH', 'edge-v': 'snapV',
};

function query(grid: GridConfig, mode: Mode, point: Point, radius = 0) {
  const { rows, cols, cellSize, outerPadding, marginTop = 0, marginRight = 0, marginBottom = 0, marginLeft = 0 } = grid;
  return gridSample(modes[mode], point.x, point.y, radius,
    [rows, cols, cellSize, outerPadding, marginTop, marginRight, marginBottom, marginLeft]);
}

export function gridLocation(grid: GridConfig, mode: 'cell' | 'margin' | 'vertex', point: Point, radius = 0) {
  const pos = query(grid, mode, point, radius);
  return pos?.length === 2 ? { row: pos[0], col: pos[1] } : null;
}

export function edgeLocation(grid: GridConfig, point: Point, radius: number) {
  const pos = query(grid, 'edge', point, radius);
  if (pos?.length !== 3 || (pos[2] !== 0 && pos[2] !== 1)) return null;
  const type = pos[2] === 1 ? 'v' as const : 'h' as const;
  return { type, row: pos[0], col: pos[1] };
}

export function withinFrame(grid: GridConfig, point: Point) {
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
