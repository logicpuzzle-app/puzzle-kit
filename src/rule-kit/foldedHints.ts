import type { CellSample } from './boardPlan.js';
import { panelSlot, singlePanel } from './diagram.js';
import { ringValues } from './ringPlan.js';

const caption = (rows: number) => rows % 2 ? '下半分（上段中央が鏡）' : '下半分（上辺が鏡）';

/** The provider stores the lower rectangle, starting with the middle
 * row on odd boards. Flat slots here belong to the interchange format. */
export function readFoldedHints(h: number, w: number, items: unknown[]): CellSample {
  const panel = singlePanel(items, ['title', 'h', 'w', 'clues', 'grey']);
  const start = Math.floor(h / 2);
  if (panel.title !== caption(h) || panel.h !== h - start || panel.w !== w ||
      !Array.isArray(panel.clues) || !Array.isArray(panel.grey) || panel.grey.length)
    throw Error('Invalid folded diagram');
  const cells: CellSample['cells'] = Array(h * w).fill(null);
  for (const entry of panel.clues) {
    if (!Array.isArray(entry) || entry.length !== 3) throw Error('Invalid diagram entry');
    const [row, col, values] = entry;
    const local = panelSlot(h - start, w, row, col);
    if (local === undefined || cells[start * w + local] !== null || !Array.isArray(values) ||
        !Array.from(values).every(v => Number.isInteger(v) && v >= -1 && v <= 8))
      throw Error('Invalid or repeated diagram clue');
    const clue = 'seq:' + values.map(n => n === -1 ? '?' : n).join(',');
    if (!ringValues(clue, 'runs')) throw Error('Invalid folded run');
    cells[start * w + local] = clue;
    cells[(h - 1 - start - row) * w + col] = clue;
  }
  return { h, w, cells };
}

export function foldedHintsMatch({ h, w, cells }: Pick<CellSample, 'h' | 'w' | 'cells'>) {
  return cells.every((value, slot) => {
    const row = Math.floor(slot / w);
    return row >= h / 2 || cells[(h - 1 - row) * w + slot % w] === value;
  });
}

export function writeFoldedHints(sample: CellSample) {
  const { h, w, cells } = sample;
  const start = Math.floor(h / 2);
  if (!foldedHintsMatch(sample)) throw Error('Asymmetric clues');
  const clues: [number, number, number[]][] = [];
  for (let slot = start * w; slot < cells.length; slot++) {
    if (cells[slot] === null) continue;
    const values = ringValues(cells[slot], 'runs');
    if (!values) throw Error('Invalid diagram runs');
    const runs = values.map(n => {
      if (n === '?') return -1;
      if (typeof n !== 'number') throw Error('Unexpected token in folded clue');
      return n;
    });
    clues.push([Math.floor(slot / w) - start, slot % w, runs]);
  }
  const t = JSON.stringify({ title: caption(h), h: h - start, w, clues, grey: [] });
  return [{ k: 'panel', c: [], v: 0, t }];
}
