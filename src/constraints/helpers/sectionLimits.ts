import { algorithm } from '../../algorithms/runtime.js';
import { orderedAdjacencies } from '../../rule-kit/rooms.js';

/** Both axes limit each slot, even if a wall has a loose end. */
export function sampleSectionLimits(h: number, w: number, borders?: readonly number[]) {
  if (!borders || borders.length !== h * (w - 1) + w * (h - 1)) throw Error('Missing section walls');
  const limits = algorithm<number[]>({ limits: { h, w, borders } });
  if (!limits || limits.length !== h * w) throw Error('Invalid section wall');
  return limits;
}

export function sectionLimits<T>(rows: readonly (readonly T[])[], blocked: (a: T, b: T) => boolean) {
  if (!rows.length || !rows[0].length || rows.some(row => row.length !== rows[0].length))
    throw Error('Invalid section grid');
  const slots = rows.flat();
  if (new Set(slots).size !== slots.length) throw Error('Ambiguous section cell');
  const borders = orderedAdjacencies(rows).map(([a, b]) => Number(blocked(a, b)));
  const limits = sampleSectionLimits(rows.length, rows[0].length, borders);
  return new Map(slots.map((key, i) => [key, limits[i]]));
}
