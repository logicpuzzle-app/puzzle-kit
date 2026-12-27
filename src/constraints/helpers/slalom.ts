import type { PuzzleElements } from '../../types';
import { cellLabels, plainCellNumbers, type Lattice } from './lattice.js';
import { onlyLoopFields } from './roomLoopLayout.js';
import { gateClue } from './gateMarks.js';

type Square = 'wall' | 'start' | { vertical: number | null } | { horizontal: number | null };

export function slalomCourse(b: Lattice, problem: PuzzleElements) {
  if (b.cells.size !== b.h*b.w || !onlyLoopFields(problem, ['numbers']) ||
      !plainCellNumbers(problem, 'problem') ||
      Object.values(problem.numbers).some(n => n.sightOrder !== undefined || n.clueShade !== undefined)) return null;
  const labels = cellLabels(b, problem);
  if (!labels || labels.size !== Object.keys(problem.numbers).length) return null;
  // SDK rows are local to this view. The path slots have their own order.
  const cells: (Square | null)[] = [];
  for (const id of b.rows.flat()) {
    if (!labels.has(id)) { cells.push(null); continue; }
    const hint = gateClue(labels.get(id));
    if (!hint) return null;
    const { mark, order } = hint;
    if (mark === 'start' || mark === 'wall') cells.push(mark);
    else cells.push(mark === 'vertical' ? { vertical: order ?? null } : { horizontal: order ?? null });
  }
  return { width: b.w, height: b.h, cells };
}
