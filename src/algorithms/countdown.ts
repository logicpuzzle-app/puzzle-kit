import { algorithm } from './runtime.js';
import type { Lattice } from '../constraints/helpers/lattice.js';

// Use only the ordered slots for this particular board and request.
// No reports checks whether the SDK and the preset share these rules.
export function countdown(b: Lattice, clues: ReadonlyMap<string, number>,
  reports?: readonly (number | null)[], complete = false) {
  const given = b.rows.flat().map(id => clues.get(id) ?? null);
  return algorithm<[number, number, boolean][]>({
    countdown: { height: b.h, width: b.w, given, reports, complete },
  });
}
