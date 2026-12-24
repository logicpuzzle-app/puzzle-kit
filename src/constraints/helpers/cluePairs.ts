/** Relative coordinates inside a rectangular workspace. Cell references
 * are resolved separately on the currently open lattice. */
export type CluePair = 'horizontal' | 'adjacent-grids';

export function otherClue(pair: CluePair, h: number, w: number, row: number, col: number) {
  if (pair === 'horizontal') return [h - row - 1, col] as const;
  if (w !== 2 * h) return;
  return [row, col < h ? col + h : col - h] as const;
}

export function pairedHintsMatch(pair: CluePair, h: number, w: number, cells: readonly unknown[]) {
  if (cells.length !== h * w) return false;
  return cells.every((value, slot) => {
    const other = otherClue(pair, h, w, Math.floor(slot / w), slot % w);
    return !!other && cells[other[0] * w + other[1]] === value;
  });
}
