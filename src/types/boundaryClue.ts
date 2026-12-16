/** A rule clue is independent of stroke styling. */
export const boundaryClues = ['room-wall', 'tile-seam'] as const;
export type BoundaryClue = typeof boundaryClues[number];
