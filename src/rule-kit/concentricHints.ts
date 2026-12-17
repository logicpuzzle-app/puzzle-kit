import { concentricClue, type Run } from '../constraints/helpers/runValues.js';
import type { CellSample } from './boardPlan.js';
import { panelSlot, record } from './diagram.js';

const title = '外周16マスのヒント';

function runs(values: unknown) {
  if (!Array.isArray(values) || !values.length || !Array.from(values).every(n => Number.isInteger(n) && n >= -1))
    throw Error('Invalid run list');
  return values.map(n => n === -1 ? '?' : n).join(',');
}

/** The inner list uses slots, the outer diagram uses coordinate pairs.
 * Either may be absent. The order of the two lists does not imply pairing. */
export function readConcentricHints(h: number, w: number, clues: unknown[], items: unknown[]): CellSample {
  const [item] = items;
  if (items.length !== 1 || !record(item, ['k', 'c', 'v', 't']) || item.k !== 'panel' ||
      item.v !== 0 || !Array.isArray(item.c) || item.c.length || typeof item.t !== 'string')
    throw Error('Expected one outer diagram');
  const panel: unknown = JSON.parse(item.t);
  if (!record(panel, ['title', 'h', 'w', 'clues']) || panel.title !== title ||
      panel.h !== h || panel.w !== w || !Array.isArray(panel.clues)) throw Error('Invalid outer diagram');
  const inner = new Map<number, string>(), outer = new Map<number, string>();
  for (const entry of clues) {
    if (!Array.isArray(entry) || entry.length !== 2) throw Error('Invalid inner clue');
    const [slot, values] = entry;
    if (!Number.isInteger(slot) || slot < 0 || slot >= h * w || inner.has(slot))
      throw Error('Invalid or repeated inner location');
    inner.set(slot, runs(values));
  }
  for (const entry of panel.clues) {
    if (!Array.isArray(entry) || entry.length !== 3) throw Error('Invalid outer clue');
    const [row, col, values] = entry;
    const slot = panelSlot(h, w, row, col);
    if (slot === undefined || outer.has(slot)) throw Error('Invalid or repeated outer location');
    outer.set(slot, runs(values));
  }
  const cells = Array.from({ length: h * w }, (_, i) => {
    if (!inner.has(i) && !outer.has(i)) return null;
    const pair = concentricClue((inner.get(i) ?? '') + '/' + (outer.get(i) ?? ''));
    if (!pair) throw Error('Invalid concentric clue');
    return 'text:' + pair.text;
  });
  return { h, w, cells };
}

export function writeConcentricHints({ h, w, cells }: CellSample) {
  const clues: [number, number[]][] = [], outer: [number, number, number[]][] = [];
  const encode = (list: Run[]) => list.map(n => n === '?' ? -1 : n);
  cells.forEach((cell, slot) => {
    if (cell === null) return;
    const pair = typeof cell === 'string' && cell.startsWith('text:') && concentricClue(cell.slice(5));
    if (!pair) throw Error('Invalid concentric clue');
    if (pair.inner.length) clues.push([slot, encode(pair.inner)]);
    if (pair.outer.length) outer.push([Math.floor(slot / w), slot % w, encode(pair.outer)]);
  });
  const t = JSON.stringify({ title, h, w, clues: outer });
  return { clues, items: [{ k: 'panel', c: [], v: 0, t }] };
}
