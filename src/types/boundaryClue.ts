/** A rule clue is independent of stroke styling. */
export const boundaryClues = ['room-wall', 'tile-seam'] as const;

// Keep the file's numeric vocabulary at its boundary. The editor stores
// the meaning of a mark, not its color, dash pattern or line width.
export const pairClues = ['equal-dot', 'different-wall', 'equal-gap'] as const;
export type PairClue = typeof pairClues[number];
export type BoundaryClue = typeof boundaryClues[number] | PairClue;
export type PairMode = 'equal-pairs' | 'opposite-pairs';

export function isPairMode(value: unknown): value is PairMode {
  return value === 'equal-pairs' || value === 'opposite-pairs';
}

export function boundaryChoices(mode?: PairMode): readonly BoundaryClue[] {
  switch (mode) {
    case 'equal-pairs': return ['equal-dot'];
    case 'opposite-pairs': return ['different-wall', 'equal-gap'];
    default: return boundaryClues;
  }
}

export function isPairClue(value: unknown): value is PairClue {
  return pairClues.some(clue => clue === value);
}
