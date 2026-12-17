/** Limits for an installed rectangular program. Only playable cells count. */
export interface BoardBounds {
  readonly gridType: 'square';
  readonly minSide?: number;
  readonly maxSide: number;
  readonly maxArea: number;
  readonly squareSides?: readonly number[];
}

export const rectangularBounds: BoardBounds = Object.freeze({ gridType: 'square', maxSide: 50, maxArea: 2500 });
export const ringBounds: BoardBounds = Object.freeze({ ...rectangularBounds, maxArea: 1600 });

export function sizeIssue(bounds: BoardBounds, rows: number, cols: number) {
  if (![rows, cols].every(n => Number.isInteger(n) && n >= (bounds.minSide ?? 1) && n <= bounds.maxSide)) return 'side';
  if (rows * cols > bounds.maxArea) return 'area';
  if (bounds.squareSides && (rows !== cols || !bounds.squareSides.includes(rows))) return 'shape';
}

export function fitsBoard(bounds: BoardBounds, grid: { gridType: string; rows: number; cols: number }) {
  return grid.gridType === bounds.gridType && !sizeIssue(bounds, grid.rows, grid.cols);
}
