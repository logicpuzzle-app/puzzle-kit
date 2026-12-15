import type { GridConfig } from '../types';
import { gridSlots } from '../utils/gridReferences';
import { getCellIndexById, getEdgeIndexById } from '../utils/gridUtils';

/** Solvers use positions relative to the playable rectangle. Grid cells are
 * indexed in that frame, but vertex and edge tables include outer margins. */
export function solverSlots(grid: GridConfig) {
  const slots = gridSlots(grid);
  const top = grid.marginTop ?? 0, left = grid.marginLeft ?? 0;
  const check = (r: number, c: number, maxR: number, maxC: number) => {
    if (r < 0 || c < 0 || r > maxR || c > maxC) throw new Error('Invalid solver position');
  };
  return {
    cell(r: number, c: number) {
      check(r, c, grid.rows - 1, grid.cols - 1);
      return slots.cell(r, c);
    },
    vertex(r: number, c: number) {
      check(r, c, grid.rows, grid.cols);
      return slots.vertex(r + top, c + left);
    },
    edge(type: 'h' | 'v', r: number, c: number) {
      check(r, c, grid.rows - Number(type === 'v'), grid.cols - Number(type === 'h'));
      return slots.edge(type, r + top, c + left);
    },
  };
}

export function solverCell(id: string, grid: GridConfig) {
  const pos = getCellIndexById(id, grid);
  if (!pos || pos.row < 0 || pos.row >= grid.rows || pos.col < 0 || pos.col >= grid.cols) {
    throw new Error('Solver cannot resolve this cell');
  }
  return pos;
}

export function solverEdge(id: string, grid: GridConfig) {
  const pos = getEdgeIndexById(id, grid);
  if (!pos) throw new Error('Solver cannot resolve this edge');
  return { type: pos.type, row: pos.row - (grid.marginTop ?? 0), col: pos.col - (grid.marginLeft ?? 0) };
}
