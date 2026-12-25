import type { Lattice } from './lattice.js';

export interface GridWindow { top: number; left: number; height: number; width: number }

export const pairSizes = Object.freeze([4, 5].map(rows => Object.freeze({ rows, cols: 2 * rows })));

export function pairWindows(h: number, w: number): GridWindow[] {
  if (!pairSizes.some(s => s.rows === h && s.cols === w)) return [];
  return [
    { top: 0, left: 0, height: h - 1, width: h - 1 },
    { top: 0, left: h, height: h, width: h },
  ];
}

export function panelAt(windows: GridWindow[], row: number, col: number) {
  return windows.findIndex(({ top, left, height, width }) =>
    top <= row && row < top + height && left <= col && col < left + width);
}

export function onPanel(board: Lattice | null, id: string) {
  const cell = board?.cells.get(id);
  return !!board && !!cell && panelAt(pairWindows(board.h, board.w), cell.row - board.top, cell.col - board.left) >= 0;
}

export function windowProjection(before: Lattice, after: Lattice) {
  const from = pairWindows(before.h, before.w), to = pairWindows(after.h, after.w);
  if (!from.length || from.length !== to.length) return;
  return (row: number, col: number) => {
    const panel = panelAt(from, row, col);
    if (panel < 0) return;
    const y = row - from[panel].top, x = col - from[panel].left;
    const target = to[panel];
    if (y < target.height && x < target.width) return after.cell(target.top + y, target.left + x);
  };
}

// The collection serializes separate grids in a strip with one column
// between them. Store their coordinates independently of the Kit layout.
export function stripPositions(windows: GridWindow[], cols: number) {
  const local: number[] = [], pos: [number, number][] = [];
  let offset = 0;
  for (const { top, left, height, width } of windows) {
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      local.push((top + y) * cols + left + x);
      pos.push([y, offset + x]);
    }
    offset += width + 1;
  }
  return { local, pos };
}
