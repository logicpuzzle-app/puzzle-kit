import { cornerAt, sheetLabels, sheetModes, validSheets, type ClueSheet, type SheetClue, type SheetMode } from '../constraints/helpers/clueSheets.js';

// The collection stores a localized caption for the single diagram.
const captions = (mode: SheetMode) => mode === 'shift-hints' ? ['移動前の数字'] : sheetLabels(mode);

export function readSheets(mode: SheetMode, side: number, items: unknown[]): ClueSheet[] {
  const n = side / sheetModes[mode].divisor;
  const titles = captions(mode), plain = mode === 'shift-hints';
  if (items.length !== titles.length) throw Error('Unexpected diagram count');
  const sheets = Array.from(items, (item, index): ClueSheet => {
    if (!item || typeof item !== 'object' || Object.keys(item).length !== 4) throw Error('Invalid diagram');
    const { k, c, v, t } = item as Record<string, unknown>;
    if (k !== 'panel' || v !== 0 || !Array.isArray(c) || c.length || typeof t !== 'string')
      throw Error('Unexpected diagram fields');
    const panel = JSON.parse(t);
    if (!panel || Object.keys(panel).length !== (plain ? 4 : 7) || panel.title !== titles[index] ||
        panel.h !== n || panel.w !== n || !Array.isArray(panel.clues) ||
        (!plain && (!Array.isArray(panel.marks) || panel.marks.length > 1 ||
          ![panel.grey, panel.black].every(a => Array.isArray(a) && !a.length))))
      throw Error('Unexpected diagram size or decoration');
    const clues = Array.from(panel.clues, (raw: unknown): SheetClue => {
      if (!Array.isArray(raw) || raw.length !== 3 || !Array.isArray(raw[2]) ||
          !raw[2].every((v: number) => Number.isInteger(v) && v >= 0 && v <= 8))
        throw Error('Invalid diagram clue');
      return [raw[0], raw[1], [...raw[2]].sort().join('')];
    });
    if (plain || !panel.marks.length) return { clues };
    const mark = panel.marks[0];
    if (!Array.isArray(mark) || mark.length !== 3 || mark[2] !== '★') throw Error('Unexpected mark');
    const corner = cornerAt(n, mark[0], mark[1]);
    if (!corner) throw Error('Expected star in a corner');
    return { clues, corner };
  });
  if (!validSheets(mode, sheets, side)) throw Error('Invalid clue sheets');
  return sheets;
}

export function writeSheets(mode: SheetMode, side: number, sheets?: ClueSheet[]) {
  if (!validSheets(mode, sheets, side)) throw Error('Missing diagrams');
  const n = side / sheetModes[mode].divisor;
  const titles = captions(mode);
  return sheets.map(({ clues, corner }, index) => {
    const marks = corner ? [[corner.startsWith('n') ? 0 : n - 1, corner.endsWith('w') ? 0 : n - 1, '★']] : [];
    const t = JSON.stringify({ title: titles[index], h: n, w: n,
      clues: clues.map(([y, x, digits]) => [y, x, Array.from(digits, Number)]),
      ...(mode !== 'shift-hints' && { grey: [], black: [], marks }) });
    return { k: 'panel', c: [], v: 0, t };
  });
}
