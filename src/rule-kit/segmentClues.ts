import { maxSegmentPatterns, segmentDigits } from '../constraints/helpers/segmentClues.js';

const pixels = [
  [[0, 1], [0, 2], [0, 3]], [[1, 4], [2, 4]], [[4, 4], [5, 4]],
  [[6, 1], [6, 2], [6, 3]], [[4, 0], [5, 0]], [[1, 0], [2, 0]], [[3, 1], [3, 2], [3, 3]],
];

function panel(title: string, masks: readonly number[], first: number) {
  const black: number[][] = [], grey: number[][] = [], marks: [number, number, string][] = [];
  masks.forEach((mask, i) => {
    const y = Math.floor(i / 5) * 9, x = i % 5 * 6;
    pixels.forEach((points, bit) => {
      const target = mask & (1 << bit) ? black : grey;
      for (const [dy, dx] of points) target.push([y + dy, x + dx]);
    });
    marks.push([y + 7, x + 2, String(i + first)]);
  });
  const h = Math.ceil(masks.length / 5) * 9 - 1, w = Math.min(5, masks.length) * 6 - 1;
  return { k: 'panel', c: [], v: 0, t: JSON.stringify({ title, h, w, clues: [], black, grey, marks }) };
}

const originals = panel('元の数字', segmentDigits, 0);
const visible = (masks: number[]) => panel('残った線（盤の番号）', masks, 1);

// Only the collection format uses one-based entries in the printed key.
// Inside Kit each cell stores the actual strokes, even when two clues match.
export function segmentKey(params: unknown, items: unknown[]) {
  if (!Array.isArray(params) || !params.length || params.length > maxSegmentPatterns ||
      !Array.from(params).every(v => Number.isInteger(v) && v >= 0 && v <= 127))
    throw Error('Invalid segment key');
  const expected = [visible(params), originals];
  if (items.length !== expected.length || expected.some(({ t }, i) => {
    const item = items[i] as Record<string, unknown> | undefined;
    return !item || Object.keys(item).length !== 4 || item.k !== 'panel' || item.v !== 0 ||
      !Array.isArray(item.c) || item.c.length || item.t !== t;
  })) throw Error('Mismatched segment diagram');
  return {
    list: params.map(String),
    read: (_slot: number, values: number[]) => 'seq:' + values.map(n => {
      if (n < 1 || n > params.length) throw Error('Unknown segment pattern');
      return params[n - 1];
    }).join(','),
  };
}

export function segmentProblem(clues: [number, number[]][], list: string[]) {
  // Keep the imported key (including unused shapes). Append new shapes on
  // demand. At the provider limit, discard only unreferenced entries.
  const needed = new Set(clues.flatMap(([, masks]) => masks));
  const params = list.map(Number);
  for (const mask of needed) if (!params.includes(mask)) params.push(mask);
  if (params.length > maxSegmentPatterns) params.splice(0, params.length, ...needed);
  if (params.length > maxSegmentPatterns) throw Error('Too many distinct segment patterns');
  return {
    cs: 'digital', params, items: [visible(params), originals],
    clues: clues.map(([slot, masks]) => [slot, masks.map(mask => params.indexOf(mask) + 1)]),
  };
}
