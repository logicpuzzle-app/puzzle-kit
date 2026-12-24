import { pairClues, isPairClue, type PairMode, type BoundaryClue } from '../types/boundaryClue.js';
import { isBoundaryClue } from './cluePlan.js';
import { slotPairs } from './rooms.js';

// Cell numbers only exist in the collection file. A pair points to a
// shared edge slot, in the same order used for the board projection.
export function samplePairs(h: number, w: number, items: readonly unknown[], mode: PairMode) {
  const pairs = slotPairs(h, w);
  const index = new Map<number, Map<number, number>>();
  pairs.forEach(([a, b], i) => {
    if (!index.has(a)) index.set(a, new Map());
    index.get(a)!.set(b, i);
  });
  const result = Array<BoundaryClue | null>(pairs.length).fill(null);
  for (const entry of items) {
    if (!entry || typeof entry !== 'object' || Object.keys(entry).length !== 3 ||
        !('k' in entry) || entry.k !== 'edge' || !('c' in entry) || !('v' in entry) ||
        !Array.isArray(entry.c) || entry.c.length !== 2 || typeof entry.v !== 'number' ||
        !Number.isSafeInteger(entry.v)) throw Error('Invalid pair clue');
    const [a, b] = entry.c;
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b)) throw Error('Invalid cell pair');
    const i = index.get(Math.min(a, b))?.get(Math.max(a, b));
    const clue = pairClues[entry.v];
    if (i === undefined || result[i] !== null || !isBoundaryClue(clue, mode))
      throw Error('Missing neighbour or conflicting pair clue');
    result[i] = clue;
  }
  return result;
}

export function pairItems(h: number, w: number, clues: (BoundaryClue | null)[], mode: PairMode) {
  const pairs = slotPairs(h, w);
  if (pairs.length !== clues.length) throw Error('Incorrect number of shared edges');
  return pairs.flatMap((c, position) => {
    const clue = clues[position];
    if (clue === null) return [];
    if (!isPairClue(clue) || !isBoundaryClue(clue, mode)) throw Error('Unsupported pair clue');
    return [{ k: 'edge', c, v: pairClues.indexOf(clue) }];
  });
}
