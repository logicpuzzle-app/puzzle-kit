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
