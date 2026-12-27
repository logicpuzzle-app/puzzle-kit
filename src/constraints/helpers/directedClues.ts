import type { PuzzleElements } from '../../types';
import type { ArrowPuzzle } from '../schemas/arrowClues.js';
import { onlyLoopFields } from './roomLoopLayout.js';
import { arrowCounts } from './arrowCounts.js';
import type { Lattice } from './lattice.js';

export function directedClues(pid: Exclude<ArrowPuzzle, 'castle'>, b: Lattice, problem: PuzzleElements) {
  if (b.cells.size !== b.h * b.w || !onlyLoopFields(problem, ['numbers'])) return null;
  const counts = arrowCounts(b, problem);
  if (!counts || counts.size !== Object.keys(problem.numbers).length) return null;
  const clues = new Map<string, [number, number]>();
  for (const [id, n] of Object.entries(problem.numbers)) {
    const mark = counts.get(n.cellId);
    if (id !== n.id || n.layer !== 'problem' || n.candidates || n.sightOrder !== undefined ||
        n.clueShade !== undefined || typeof n.value !== 'string' || !mark ||
        mark.value !== '?' && mark.value > (pid === 'firefly' ? 255 : 5)) return null;
    clues.set(n.cellId, [n.direction ?? 0, mark.value === '?' ? -1 : mark.value]);
  }
  return clues;
}
