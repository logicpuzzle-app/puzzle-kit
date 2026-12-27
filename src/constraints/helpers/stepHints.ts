import { algorithm } from '../../algorithms/runtime.js';
import type { CellHint } from './cellHints.js';

// The external format uses even eighth-turns. The existing cross symbol
// stores four flags, clockwise from up. Each occupied cell has one symbol.
export const cardinalSteps = [
  { v: 0, dr: -1, dc: 0 }, { v: 2, dr: 0, dc: 1 },
  { v: 4, dr: 1, dc: 0 }, { v: 6, dr: 0, dc: -1 },
] as const;

export const goalMark: CellHint = {
  token: 'glyph:★', symbolType: 'text-clue:★', rotation: 0, item: { k: 'sym', t: '★', v: 1 },
};

const groups: CellHint[] = Array.from({ length: 15 }, (_, index) => {
  const directions = cardinalSteps.map((_, i) => !!((index + 1) & (1 << i)));
  const values = cardinalSteps.filter((_, i) => directions[i]).map(step => step.v);
  return {
    token: 'steps:' + values.join(','), symbolType: 'arrow_cross', rotation: 0,
    directions, item: { k: 'arrow', v: values[0] },
  };
});

export const stepMarks: readonly CellHint[] = [goalMark, ...groups];

export function stepMark(directions: unknown) {
  if (!Array.isArray(directions) || directions.length !== cardinalSteps.length) return;
  return groups.find(group => group.directions?.every((flag, i) => directions[i] === flag));
}

export function stepItems(hint: CellHint) {
  return cardinalSteps.flatMap(({ v }, i) => hint.directions?.[i] ? [{ k: 'arrow', v }] : []);
}

// Only the collection adapter combines repeated locations. A second
// occurrence of the same direction is invalid even if separated in the file.
export function addStep(value: string | null, v: unknown) {
  const index = cardinalSteps.findIndex(d => d.v === v);
  const existing = groups.find(group => group.token === value);
  if (index < 0 || (value !== null && !existing) || existing?.directions?.[index]) return;
  return stepMark(cardinalSteps.map((_, i) => i === index || !!existing?.directions?.[i]));
}

// This vocabulary contains four independent direction bits per clue. Use
// the provider's row-major slots, never the IDs that led to these slots.
const stepFlags = new Map(groups.map((group, i) => [group.token, i + 1]));
export function validSteps(cells: readonly unknown[], h: number, w: number) {
  const flags = cells.map(value => value === goalMark.token ? 16 :
    typeof value === 'string' ? stepFlags.get(value) ?? 0 : 0);
  return algorithm<boolean>({ steps: { h, w, flags } }) === true;
}
