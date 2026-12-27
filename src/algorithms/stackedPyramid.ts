import type { GridConfig } from '../types/index.js';
import { gridSample } from './runtime.js';

function fields({ rows, cellSize, outerPadding }: GridConfig) {
  return [rows, cellSize, outerPadding, 0, 0, 0, 0, 0];
}

/** Only numeric, row-local offsets go in. Column values in the output
 * refer to the staggered lattice and can have a half-cell offset. */
export function pyramidSquares(grid: GridConfig, row: number, first: number, count: number) {
  const strip = gridSample(58, first, row, count, fields(grid), 'records');
  if (strip?.length !== 1 + 7 * count) return null;
  return Array.from({ length: count }, (_, k) => {
    const i = 1 + 7 * k;
    const left = strip[i + 3], top = strip[i + 4], right = strip[i + 5], bottom = strip[i + 6];
    return {
      row, col: strip[i],
      center: { x: strip[i + 1], y: strip[i + 2] },
      vertices: [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }],
    };
  });
}

export function pyramidSquare(grid: GridConfig, row: number, col: number) {
  return pyramidSquares(grid, row, col, 1)?.[0] ?? null;
}

export function pyramidLocal(grid: GridConfig, row: number, col: number) {
  const result = gridSample(59, col, row, 0, fields(grid));
  return result?.length === 2 ? { row: result[0], col: result[1] } : null;
}
