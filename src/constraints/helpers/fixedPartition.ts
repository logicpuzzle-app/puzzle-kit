/** Keep either the number of equal bands or the dimensions of each block fixed. */
export interface BandPartition {
  readonly down: number;
  readonly across: number;
}
export type FixedPartition = BandPartition | { readonly blockRows: number; readonly blockCols: number };

export function partitionStyle(layout: FixedPartition, rows: number, cols: number) {
  const down = 'down' in layout ? layout.down : rows / layout.blockRows;
  const across = 'across' in layout ? layout.across : cols / layout.blockCols;
  if (![down, across, rows, cols].every(n => Number.isInteger(n) && n > 0 && n <= 50) ||
      rows % down || cols % across) return;
  return { showGrid: true, gridStyle: 'sudoku', blockRows: rows / down, blockCols: cols / across } as const;
}
