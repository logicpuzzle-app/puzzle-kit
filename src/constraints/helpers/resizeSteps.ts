import type { GridConfig } from '../../types';
import type { PuzzleStore } from '../../store/slices/types';
import { placedCellHint } from './cellHints';
import { lattice } from './lattice';
import { validSteps } from './stepHints';

type Source = Pick<PuzzleStore,
  'currentSchemaId' | 'workspaceSymbolReading' | 'grid' | 'topology' | 'useTopology' | 'puzzle'>;

/** Shrinking retains the top-left playing area, irrespective of margins.
 * An arrow that survives must keep its target and each indicated neighbor. */
export function stepsFit(source: Source, { rows, cols }: GridConfig) {
  const { grid, workspaceSymbolReading: mode } = source;
  if (source.currentSchemaId !== null || mode !== 'toward-star' ||
      (rows >= grid.rows && cols >= grid.cols)) return true;
  const board = lattice({ ...source, referenceMode: source.useTopology ? 'topology' : 'grid' });
  if (!board) return false;
  const retained = Array<string | null>(rows * cols).fill(null);
  for (const mark of Object.values(source.puzzle.problem.symbols)) {
    const cell = board.cells.get(mark.cellId);
    const hint = placedCellHint(mark, mode);
    if (!cell || !hint || mark.pointType !== 'cell') return false;
    const r = cell.row - board.top, c = cell.col - board.left;
    if (r >= rows || c >= cols) continue;
    const slot = r * cols + c;
    if (retained[slot] !== null) return false;
    retained[slot] = hint.token;
  }
  return validSteps(retained, rows, cols);
}
