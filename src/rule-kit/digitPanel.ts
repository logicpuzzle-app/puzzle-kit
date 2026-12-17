import { validCount } from '../constraints/helpers/boardCounts.js';
import { outsideSlot, perimeterSides, readOutsideSlot } from '../constraints/helpers/perimeter.js';
import { neededDigit, type WhiteCount } from '../constraints/helpers/whiteDigits.js';
import { validStoredRing } from '../constraints/helpers/runValues.js';
import type { CellSample } from './boardPlan.js';
import { validOutside } from './cluePlan.js';

type Item = { k: string; c: number[]; v: number; t?: string };
type Entry<T> = [number, number, T];
const title = (n: number) => '丸の候補（1〜' + n + '）';

function record(value: unknown, keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

/** The provider duplicates the circle locations in a second diagram.
 * Match its row/column entries with the main board's numbered slots,
 * retaining just one editable clue per cell. No Kit ID crosses this boundary. */
export function readDigitPanel(h: number, w: number, field: WhiteCount, params: unknown, items: unknown[]): CellSample {
  if (!Array.isArray(params) || params.length !== 1 || !validCount(field, params[0], h * w))
    throw Error('Invalid white digit range');
  const max = params[0];
  const sites = new Set<number>();
  const cells = Array<string | null>(h * w).fill(null);
  const outside = field === 'distinctDigits' ? Array<string | null>(2 * (h + w)).fill(null) : undefined;
  let panel: unknown;
  for (const item of items) {
    if (record(item, ['k', 'c', 'v']) && item.k === 'circle' && item.v === 0 &&
        Array.isArray(item.c) && item.c.length === 1) {
      const [slot] = item.c;
      if (!Number.isInteger(slot) || slot < 0 || slot >= cells.length || sites.has(slot))
        throw Error('Invalid circle location');
      sites.add(slot);
      continue;
    }
    if (!record(item, ['k', 'c', 'v', 't']) || typeof item.t !== 'string' || !Array.isArray(item.c))
      throw Error('Invalid circle diagram item');
    if (item.k === 'panel' && !item.c.length && item.v === 0 && panel === undefined) {
      panel = JSON.parse(item.t);
      continue;
    }
    if (outside && item.k === 'out' && item.c.length === 2) {
      const [side, pos] = item.c;
      const slot = Number.isInteger(side) ? outsideSlot(h, w, perimeterSides[side], pos) : undefined;
      if (slot === undefined || outside[slot] !== null || !validOutside(h, w, slot, item.t, 'white-run-sums') ||
          item.v !== Number(item.t.split(',')[0])) throw Error('Invalid outside sums');
      outside[slot] = item.t;
      continue;
    }
    throw Error('Unexpected or repeated diagram');
  }
  if (!record(panel, ['title', 'h', 'w', 'clues', 'marks']) || panel.title !== title(max) ||
      panel.h !== h || panel.w !== w || !Array.isArray(panel.clues) || !Array.isArray(panel.marks))
    throw Error('Inconsistent circle diagram');
  const add = (entry: unknown, empty: boolean) => {
    if (!Array.isArray(entry) || entry.length !== 3) throw Error('Invalid circle clue');
    const [row, col, clue] = entry;
    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row >= h || col < 0 || col >= w ||
        (empty ? clue !== '○' : !Array.isArray(clue) || !clue.length || !clue.every(Number.isInteger)))
      throw Error('Invalid circle data');
    const slot = row * w + col;
    const text = empty ? '○' : clue.join(',');
    if (!sites.delete(slot) || !validStoredRing(text, 'circle-lengths') || neededDigit(text) > max)
      throw Error('Unmatched or invalid circle');
    cells[slot] = 'text:' + text;
  };
  for (const entry of panel.clues) add(entry, false);
  for (const entry of panel.marks) add(entry, true);
  if (sites.size) throw Error('Incomplete circle diagram');
  return { h, w, cells, [field]: max, ...(outside && { outside }) };
}

/** Regenerate both diagrams from the same validated sample. Coordinate
 * pairs in the small diagram have their own documented row-major format. */
export function digitPanel({ h, w, cells, outside, ...settings }: CellSample, field: WhiteCount) {
  const max = settings[field];
  if (max === undefined || !!outside !== (field === 'distinctDigits')) throw Error('Missing digit settings');
  const clues: Entry<number[]>[] = [], marks: Entry<string>[] = [];
  const items: Item[] = [];
  cells.forEach((cell, slot) => {
    if (cell === null) return;
    if (typeof cell !== 'string' || !cell.startsWith('text:')) throw Error('Expected a circle');
    const text = cell.slice(5);
    const row = Math.floor(slot / w), col = slot % w;
    items.push({ k: 'circle', c: [slot], v: 0 });
    if (text === '○') marks.push([row, col, text]);
    else clues.push([row, col, text.split(',').map(Number)]);
  });
  const t = JSON.stringify({ title: title(max), h, w, clues, marks });
  items.push({ k: 'panel', c: [], v: 0, t });
  outside?.forEach((sums, slot) => {
    if (sums === null) return;
    const at = readOutsideSlot(h, w, slot);
    if (!at || typeof sums !== 'string') throw Error('Invalid outside sum');
    items.push({ k: 'out', c: [perimeterSides.indexOf(at.side), at.index], v: Number(sums.split(',')[0]), t: sums });
  });
  return { params: [max], items };
}
