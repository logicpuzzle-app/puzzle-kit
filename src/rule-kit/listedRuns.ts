import { validList } from '../constraints/helpers/boardLists.js';
import { panelSlot, singlePanel } from './diagram.js';
import type { CellSample } from './boardPlan.js';

/** Each group supplies one gray site. A repeated group is a separate
 * occurrence, and a single zero is an actual clue. */
export function assignedList(label: unknown, cells: number, sites: number) {
  if (!label || typeof label !== 'object') throw Error('Missing clue list');
  const { k, c, v, t } = label as Record<string, unknown>;
  if (Object.keys(label).length !== 4 || k !== 'label' || v !== 0 ||
      !Array.isArray(c) || c.length || typeof t !== 'string') throw Error('Unexpected clue list');
  const list = t.split('／').map(group => {
    const digits = group.trim();
    if (!/^[0-8](?:,[1-8]){0,3}$/u.test(digits)) throw Error('Invalid hint group');
    return digits.split(',').sort().join('');
  });
  if (list.length !== sites || !validList('surrounding', list, cells))
    throw Error('Expected one valid clue for each gray site');
  return list;
}

export function assignedLabel(list: string[]) {
  return { k: 'label', c: [], v: 0, t: list.map(digits => digits.split('').join(',')).join(' ／ ') };
}

const initialTitle = '消す前の盤';
const cluesTitle = 'ヒント';
const widthOfList = (n: number) => Math.min(6, n);

function diagram(item: unknown, title: string) {
  const p = singlePanel([item], ['title', 'h', 'w', 'black', 'clues', 'grey', 'marks']);
  if (p.title !== title || !Array.isArray(p.black) || !Array.isArray(p.clues) ||
      !Array.isArray(p.grey) || p.grey.length || !Array.isArray(p.marks) || p.marks.length)
    throw Error('Unexpected diagram or dimensions');
  return { h: p.h, w: p.w, black: p.black as unknown[], clues: p.clues as unknown[] };
}

/** The mask coordinates address board cells. Hint coordinates address a
 * different diagram and preserve its order, including repeated clues. */
export function readListedRuns(h: number, w: number, items: unknown[]) {
  if (items.length !== 2) throw Error('Expected mask and clue list');
  const mask = diagram(items[0], initialTitle);
  if (mask.h !== h || mask.w !== w || mask.clues.length || mask.black.length > h * w) throw Error('Unexpected mask entries');
  const background = Array<boolean>(h * w).fill(false);
  for (const mark of mask.black) {
    if (!Array.isArray(mark) || mark.length !== 2) throw Error('Expected mask coordinates');
    const slot = panelSlot(h, w, mark[0], mark[1]);
    if (slot === undefined || background[slot]) throw Error('Invalid or repeated mask cell');
    background[slot] = true;
  }
  const table = diagram(items[1], cluesTitle);
  if (!table.clues.length || table.clues.length >= h * w)
    throw Error('Invalid number of hints');
  const width = widthOfList(table.clues.length), height = Math.ceil(table.clues.length / width);
  const { clues } = table;
  if (table.h !== height || table.w !== width || table.black.length) throw Error('Unexpected clue layout');
  const list = new Array<string>(clues.length);
  for (const clue of clues) {
    if (!Array.isArray(clue) || clue.length !== 3) throw Error('Expected clue');
    const [r, c, values] = clue;
    const slot = panelSlot(height, width, r, c);
    if (slot === undefined || slot >= list.length || slot in list || !Array.isArray(values) ||
        !values.every(n => Number.isInteger(n) && n >= 0 && n <= 8)) throw Error('Invalid hint entry');
    list[slot] = Array.from(values, Number).sort((a, b) => a - b).join('');
  }
  if (!validList('surrounding', list, h * w)) throw Error('Invalid hint list');
  return { h, w, background, cells: Array<null>(h * w).fill(null), list };
}

export function writeListedRuns({ h, w, background, cells, list }: CellSample) {
  if (!background || background.length !== h * w || cells.some(c => c !== null) ||
      !validList('surrounding', list, h * w)) throw Error('Invalid mask or hint list');
  const panel = (title: string, h: number, w: number, clues: unknown[], black: number[][]) => ({
    k: 'panel', c: [], v: 0, t: JSON.stringify({ title, h, w, clues, grey: [], black, marks: [] }),
  });
  const width = widthOfList(list.length);
  return [
    panel(initialTitle, h, w, [], background.flatMap((marked, i) => marked ? [[Math.floor(i / w), i % w]] : [])),
    panel(cluesTitle, Math.ceil(list.length / width), width,
      list.map((s, i) => [Math.floor(i / width), i % width, Array.from(s, Number)]), []),
  ];
}
