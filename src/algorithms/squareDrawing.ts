import type { GridConfig, Point } from '../types/index.js';
import { gridSample } from './runtime.js';

// The grid uses a physical origin for vertices, edge centers and point
// generation. Cell indices are relative to the playable part of the board.
// Keep a small strip of numbers per axis and origin. Neither the grid nor
// any object returned to callers is shared or cached.
interface Strip {
  start: number;
  end: number;
  size: number;
  pad: number;
  origin: number;
  values: number[];
}
const strips: (Strip | undefined)[] = [];
const axisMode = 53;
const batch = 256;

function invalid(): never {
  throw new RangeError('Square grid geometry is unavailable or outside the supported range');
}

function loadStrip(slot: number, axis: 'x' | 'y', origin: number, grid: GridConfig) {
  const length = axis === 'x' ? grid.cols : grid.rows;
  const first = -origin;
  const end = length + ((axis === 'x' ? grid.marginRight : grid.marginBottom) ?? 0) + 1;
  const inside = slot >= first && slot < end;
  const start = inside ? first + Math.floor((slot - first) / batch) * batch : slot;
  const count = inside ? Math.min(end - start, batch) : 1;
  const { cellSize: size, outerPadding: pad } = grid;
  const values = gridSample(axisMode, start, 1, count, [length, size, pad, origin, 0, 0, 0, 0], 'records');
  if (values?.length !== 1 + 3 * count) return invalid();
  return { start, end: start + count, size, pad, origin, values };
}

// A numeric position depends on the axis origin, scale and padding,
// independently of how many cells are in the current board. Reusing it
// has no bearing on whether that slot refers to an actual cell.
function axis(grid: GridConfig, horizontal: boolean, logical: boolean, slot: number) {
  if (!Number.isSafeInteger(slot)) return invalid();
  const origin = logical ? (horizontal ? grid.marginLeft : grid.marginTop) ?? 0 : 0;
  const key = (horizontal ? 1 : 0) + (logical ? 2 : 0);
  const prior = strips[key];
  if (prior && slot >= prior.start && slot < prior.end && prior.size === grid.cellSize &&
      prior.pad === grid.outerPadding && prior.origin === origin) return prior;
  const strip = loadStrip(slot, horizontal ? 'x' : 'y', origin, grid);
  strips[key] = strip;
  return strip;
}

function position(strip: Strip, slot: number, part: 0 | 1 | 2) {
  return strip.values[1 + (slot - strip.start) * 3 + part];
}

export function squarePosition(grid: GridConfig, row: number, col: number,
  target: 'cell' | 'physical-cell' | 'vertex' | 'edge-h' | 'edge-v'): Point {
  const logical = target === 'cell';
  const center = logical || target === 'physical-cell';
  return {
    x: position(axis(grid, true, logical, col), col, center || target === 'edge-h' ? 1 : 0),
    y: position(axis(grid, false, logical, row), row, center || target === 'edge-v' ? 1 : 0),
  };
}

export function squareCorners(grid: GridConfig, row: number, col: number): Point[] {
  const horizontal = axis(grid, true, true, col);
  const vertical = axis(grid, false, true, row);
  const x = position(horizontal, col, 0), right = position(horizontal, col, 2);
  const y = position(vertical, row, 0), bottom = position(vertical, row, 2);
  return [{ x, y }, { x: right, y }, { x: right, y: bottom }, { x, y: bottom }];
}

export function squareDimensions(grid: GridConfig) {
  const { cellSize, outerPadding, rows, cols, marginTop = 0, marginLeft = 0, marginBottom = 0, marginRight = 0,
    exportPaddingLeft = 0, exportPaddingRight = 0, exportPaddingTop = 0, exportPaddingBottom = 0 } = grid;
  const extent = (fields: number[]) => gridSample(axisMode, 0, 0, 0, fields, 'pixels')?.[0] ?? invalid();
  return {
    width: extent([cols, cellSize, outerPadding, marginLeft, marginRight, exportPaddingLeft, exportPaddingRight, 0]),
    height: extent([rows, cellSize, outerPadding, marginTop, marginBottom, exportPaddingTop, exportPaddingBottom, 0]),
  };
}
