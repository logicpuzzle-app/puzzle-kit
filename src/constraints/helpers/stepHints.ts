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

/** Here the caller has already projected the current board into row-major
 * cells. No board keys are decoded or reused across projections. */
export function validSteps(cells: readonly unknown[], h: number, w: number) {
  let target = false, arrows = false;
  for (const [slot, value] of cells.entries()) {
    if (value === goalMark.token) {
      if (target) return false;
      target = true;
      continue;
    }
    const hint = groups.find(group => group.token === value);
    if (!hint) continue;
    arrows = true;
    for (const [i, { dr, dc }] of cardinalSteps.entries()) {
      if (!hint.directions?.[i]) continue;
      const r = Math.floor(slot / w) + dr, c = slot % w + dc;
      if (r < 0 || c < 0 || r >= h || c >= w) return false;
    }
  }
  return !arrows || target;
}
