import type { PuzzleState } from '../types';
import type { SolveResult } from './types';

// The built-in solver accepts only positive island sizes. Dropping a question
// mark here would silently solve a different problem.
export function unsupportedNurikabeClue(problem: PuzzleState['problem']): SolveResult | null {
  const unknown = Object.values(problem.numbers ?? {}).some(n => ['?', '？', '-2'].includes(n.value));
  return unknown ? { success: false, status: 'error', error: 'Use cspuz for Nurikabe with ? clues.' } : null;
}
