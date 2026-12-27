import type { PuzzleElements } from '../../types';
import type { ArrowPuzzle } from '../schemas/arrowClues.js';
import { boxMark } from './boxMarks.js';
import { cellLabels } from './lattice.js';
import { onlyLoopFields } from './roomLoopLayout.js';
import { arrowCounts } from './arrowCounts.js';
import type { Lattice } from './lattice.js';

export function directedClues(pid: Exclude<ArrowPuzzle, 'castle' | 'yajisoko'>, b: Lattice, problem: PuzzleElements) {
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

export function boxClues(b: Lattice, problem: PuzzleElements) {
  if (b.cells.size !== b.h * b.w || !onlyLoopFields(problem, ['numbers'])) return null;
  const labels = cellLabels(b, problem);
  if (!labels || labels.size !== Object.keys(problem.numbers).length) return null;
  const boxes = new Set<string>(), walls = new Set<string>();
  const arrows = new Map<string, [number, number]>();
  for (const [id, n] of Object.entries(problem.numbers)) {
    if (id !== n.id || n.layer !== 'problem' || n.candidates || n.sightOrder !== undefined ||
        n.angle !== undefined || n.clueShade !== undefined || n.position !== 'center' || !labels.has(n.cellId)) return null;
    const mark = boxMark(n.value, n.direction);
    if (mark === undefined) return null;
    if (mark === 'box') boxes.add(n.cellId);
    else if (mark === 'wall') walls.add(n.cellId);
    else arrows.set(n.cellId, [n.direction ?? 0, mark]);
  }
  return { boxes, walls, arrows };
}
