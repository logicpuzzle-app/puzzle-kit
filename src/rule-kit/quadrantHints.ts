import { allowedInQuadrant, quadrantAt, quadrantReadings } from '../constraints/helpers/quadrantHints.js';

const zone = (h: number, w: number, slot: number) => quadrantAt(Math.floor(slot / w), slot % w, h, w);

function regions(h: number, w: number) {
  return quadrantReadings.map(({ name }) => ({
    k: 'region', v: 0, t: name,
    c: Array.from({ length: h * w }, (_, slot) => slot).filter(slot => zone(h, w, slot).name === name),
  }));
}

export function readQuadrantSample(h: number, w: number, clues: unknown[], items: unknown[]) {
  const cells = Array<string | null>(h * w).fill(null);
  const expected = new Map<string, readonly number[]>(regions(h, w).map(r => [r.t, r.c]));
  const put = (slot: number, text: string, numeric: boolean) => {
    const q = zone(h, w, slot);
    if (!Number.isInteger(slot) || cells[slot] !== null || q.numeric !== numeric || !allowedInQuadrant(q, text))
      throw Error('Invalid or repeated quadrant clue');
    cells[slot] = 'text:' + text;
  };
  for (const clue of clues) {
    if (!Array.isArray(clue) || clue.length !== 2 || !Array.isArray(clue[1]) ||
        !Array.from(clue[1]).every(d => Number.isInteger(d) && d >= 0 && d <= 9))
      throw Error('Invalid quadrant digits');
    put(clue[0], clue[1].join(','), true);
  }
  for (const item of items) {
    if (!item || typeof item !== 'object' || Object.keys(item).length !== 4)
      throw Error('Invalid quadrant item');
    const { k, t, c, v } = item as Record<string, unknown>;
    if (v !== 0 || !Array.isArray(c) || typeof t !== 'string') throw Error('Invalid quadrant fields');
    if (k === 'ctext' && c.length === 1) put(c[0], t, false);
    else {
      const slots = expected.get(t);
      if (k !== 'region' || !slots || c.length !== slots.length || !slots.every(i => c.includes(i)))
        throw Error('Unexpected quadrant');
      expected.delete(t);
    }
  }
  if (expected.size) throw Error('Missing quadrant');
  return { h, w, cells };
}

export function writeQuadrantSample(h: number, w: number, cells: readonly unknown[]) {
  const clues: [number, number[]][] = [];
  const items: { k: string; v: number; t: string; c: number[] }[] = regions(h, w);
  cells.forEach((mark, slot) => {
    if (mark === null) return;
    if (typeof mark !== 'string' || !mark.startsWith('text:')) throw Error('Missing quadrant clue text');
    const t = mark.slice(5), q = zone(h, w, slot);
    if (!allowedInQuadrant(q, t)) throw Error('Unexpected clue in quadrant');
    if (q.numeric) clues.push([slot, t.split(',').map(Number)]);
    else items.push({ k: 'ctext', v: 0, t, c: [slot] });
  });
  return { cs: 'letters', clues, items };
}
