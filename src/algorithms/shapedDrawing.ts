import type { GridConfig, Point } from '../types/index.js';
import { triangleColumns } from '../utils/triangleLayout.js';
import { gridSample } from './runtime.js';

type Shape = 'hex' | 'triangle' | 'pyramid';
const modes = { hex: 41, triangle: 43, pyramid: 45, measures: 46, counts: 47 };
const empty = [0,0,0,0,0,0,0,0];

function invalid(): never {
  throw new RangeError('Editor geometry is unavailable or outside the supported range');
}

export function shapedSize(shape: 'hex' | 'triangle', size: number) {
  const v = gridSample(modes.measures, 0, 0, size, empty, 'pair');
  if (v?.length !== 3) return invalid();
  return shape === 'hex' ? { width: v[0], height: v[1] } : { width: v[1], height: v[0] };
}

export function triangleOrientation(row: number, col: number) {
  const v = gridSample(modes.measures, col, row, 1, empty, 'pair');
  if (v?.length !== 3 || (v[2] !== 0 && v[2] !== 1)) return invalid();
  return v[2] === 1 ? 'up' : 'down';
}

export function pyramidCounts(n: number) {
  const v = gridSample(modes.counts, 0, n, 0, empty);
  return v?.length === 2 ? v : invalid();
}

// The SVG renderer visits consecutive columns. Keep one strip of at
// most 64 *numeric* records. There are no entity references or shared
// Point objects. Compare every input even when a config is edited in place.
interface Strip {
  mode: number;
  row: number;
  col: number;
  end: number;
  stride: number;
  fields: number[];
  pixels: number[];
}
let latest: Strip | undefined;

function drawingMode(shape: Shape, grid: GridConfig) {
  const phase = shape === 'triangle' ? grid.trianglePhase ?? 0 : shape === 'hex' ? grid.hexRowOffset ?? 0 : 0;
  if (phase !== 0 && phase !== 1) return invalid();
  return modes[shape] + phase;
}

function columns(shape: Shape, grid: GridConfig) {
  return shape === 'pyramid' ? grid.rows : shape === 'triangle' ? triangleColumns(grid, 'pair') : grid.cols;
}

export function shapedOutline(shape: Shape, grid: GridConfig) {
  const { rows, cellSize, outerPadding, marginTop = 0, marginRight = 0, marginBottom = 0, marginLeft = 0 } = grid;
  const cols = columns(shape,grid);
  if (!rows || !cols) return null;
  const values = gridSample(drawingMode(shape, grid) + 7, 0, 0, 0,
    [rows, cols, cellSize, outerPadding, marginTop, marginRight, marginBottom, marginLeft], 'pixels');
  return values?.length === (shape === 'pyramid' ? 6 : 4) ? values : invalid();
}

function strip(shape: Shape, row: number, col: number, grid: GridConfig) {
  const { rows, cellSize, outerPadding, marginTop = 0, marginRight = 0, marginBottom = 0, marginLeft = 0 } = grid;
  if (!Number.isSafeInteger(col)) return invalid();
  const mode = drawingMode(shape, grid);
  const cols = columns(shape,grid);
  const prev = latest;
  if (prev && prev.mode === mode && prev.row === row && col >= prev.col && col < prev.end &&
      prev.fields[0] === rows && prev.fields[1] === cols && prev.fields[2] === cellSize &&
      prev.fields[3] === outerPadding && prev.fields[4] === marginTop && prev.fields[5] === marginRight &&
      prev.fields[6] === marginBottom && prev.fields[7] === marginLeft) return prev;
  const fields = [rows, cols, cellSize, outerPadding, marginTop, marginRight, marginBottom, marginLeft];
  const count = col >= 0 && col < cols ? Math.min(64, cols - col) : 1;
  const pixels = gridSample(mode, col, row, count, fields, 'records');
  const stride = shape === 'hex' ? 14 : 8;
  if (pixels?.length !== count * stride) return invalid();
  latest = { mode, row, col, end: col + count, stride, fields, pixels };
  return latest;
}

export function shapedCenter(shape: Shape, row: number, col: number, grid: GridConfig): Point {
  const s = strip(shape, row, col, grid);
  const i = (col - s.col) * s.stride;
  return { x: s.pixels[i], y: s.pixels[i+1] };
}

export function shapedVertices(shape: Shape, row: number, col: number, grid: GridConfig): Point[] {
  const s = strip(shape, row, col, grid);
  const start = (col - s.col) * s.stride;
  const points: Point[] = [];
  for (let i = start + 2; i < start + s.stride; i += 2)
    points.push({ x: s.pixels[i], y: s.pixels[i+1] });
  return points;
}
