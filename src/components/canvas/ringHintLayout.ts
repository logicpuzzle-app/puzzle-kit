import type { PuzzleElements } from '../../types';

export function circledCells(problem: PuzzleElements) {
  return new Set(Object.values(problem.numbers).filter(n => n.position === 'center').map(n => n.cellId));
}

// Each group is inside the cell already resolved by the board renderer.
const runOffsets = [
  [],
  [[0, 0]],
  [[-0.2, -0.2], [0.2, 0.2]],
  [[0, -0.22], [-0.22, 0.22], [0.22, 0.22]],
  [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]],
];

export function hintPosition(count: number, i: number) {
  if (count <= 4) return runOffsets[count][i];
  const row = Math.floor(i / 3);
  const columns = Math.min(3, count - row * 3);
  return [(i % 3 - (columns - 1) / 2) * 0.31, (row - (Math.ceil(count / 3) - 1) / 2) * 0.31];
}

// Choose an unused part of the cell, in the same units as hintPosition.
// The first four layouts use diagonals or corners. Longer clues fill
// three columns, leaving space below two rows or beside a short last row.
export function hintDotOffset(count: number): [number, number] {
  if (count === 2 || count === 3) return [0.34, -0.34];
  if (count === 4) return [0, 0.36];
  if (count === 5 || count === 6) return [0, 0.39];
  if (count === 8) return [0.39, 0.32];
  return [0.32, 0.32];
}
