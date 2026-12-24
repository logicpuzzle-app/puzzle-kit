import { outsideSlot, perimeterSides, readOutsideSlot } from '../constraints/helpers/perimeter.js';
import { validOutside } from './cluePlan.js';
import { sampleOutlines } from './rooms.js';
import type { CellSample } from './boardPlan.js';
import { ringValues } from './ringPlan.js';

type PlateItem = { k: string; c: number[]; v: number; t?: string };

// Keep actual pairs as outlines. A singleton is a white cell, optionally
// carrying a numeric clue. The provider uses the same item kind for both.
export function readPlates(h: number, w: number, items: unknown[]): CellSample {
  const cells = Array<string | null>(h * w).fill(null);
  const outside = Array<string | null>(2 * (h + w)).fill(null);
  const groups: number[][] = [];
  for (const raw of items) {
    const item = raw as PlateItem;
    if (!item || typeof item !== 'object' || !Array.isArray(item.c) ||
        !Number.isInteger(item.v) || !item.c.every(Number.isInteger) ||
        Object.keys(item).some(k => !['k', 'c', 'v', 't'].includes(k)) ||
        ('t' in item && typeof item.t !== 'string')) throw Error('Invalid plate input');
    const [first, second] = item.c;
    if (item.k === 'out' && item.c.length === 2 && item.t) {
      const pos = outsideSlot(h, w, perimeterSides[first], second);
      if (pos === undefined || outside[pos] !== null || !validOutside(h, w, pos, item.t, 'pole-counts') ||
          item.v !== Number(item.t.slice(1))) throw Error('Invalid signed outside count');
      outside[pos] = item.t;
      continue;
    }
    if (item.k !== 'region' || item.v !== 0 || ![1, 2].includes(item.c.length))
      throw Error('Invalid plate size');
    if (item.t !== undefined) {
      if (item.c.length !== 1 || !/^\d(?:·\d)*$/.test(item.t)) throw Error('Expected a numbered singleton');
      const clue = 'seq:' + item.t.replaceAll('·', ',');
      if (first < 0 || first >= cells.length || !ringValues(clue, 'printed-runs'))
        throw Error('Invalid singleton clue');
      cells[first] = clue;
    }
    groups.push(item.c);
  }
  // Check disjointness and adjacency before dropping singleton outlines.
  const outlines = sampleOutlines(h, w, groups).filter(group => group.length === 2);
  return { h, w, cells, outlines, outside };
}

export function plateItems({ h, w, cells, outlines, outside }: CellSample) {
  if (!outlines || !outside) throw Error('Missing plate data');
  const items: PlateItem[] = outlines.map(c => ({ k: 'region', c, v: 0 }));
  const paired = new Set(outlines.flat());
  cells.forEach((value, slot) => {
    if (paired.has(slot)) return;
    const t = value === null ? undefined : ringValues(value, 'printed-runs')?.join('·');
    if (value !== null && !t) throw Error('Expected a printed clue');
    items.push({ k: 'region', c: [slot], v: 0, ...(t && { t }) });
  });
  outside.forEach((value, slot) => {
    if (value === null) return;
    const at = readOutsideSlot(h, w, slot);
    if (!at || typeof value !== 'string') throw Error('Invalid signed count');
    items.push({ k: 'out', c: [perimeterSides.indexOf(at.side), at.index], t: value, v: Number(value.slice(1)) });
  });
  return items;
}
