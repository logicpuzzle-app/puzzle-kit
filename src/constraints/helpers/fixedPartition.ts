import type { GridConfig } from '../../types/index.js';

/** Counts of equal bands, independent of a particular board size. */
export interface FixedPartition {
  readonly down: number;
  readonly across: number;
}

export function partitionStyle({ down, across }: FixedPartition, rows: number, cols: number) {
  if (![down, across, rows, cols].every(n => Number.isInteger(n) && n > 0 && n <= 50) ||
      rows % down || cols % across) return;
  return { showGrid: true, gridStyle: 'sudoku', blockRows: rows / down, blockCols: cols / across } as const;
}

export function matchesPartition(partition: FixedPartition, grid: GridConfig) {
  const style = partitionStyle(partition, grid.rows, grid.cols);
  return !!style && grid.gridType === 'square' && grid.showGrid === style.showGrid &&
    grid.gridStyle === style.gridStyle && grid.blockRows === style.blockRows && grid.blockCols === style.blockCols;
}
