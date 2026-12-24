import { cornerAt, filledMask, sheetLabels, sheetModes, validSheets, type ClueSheet, type SheetClue, type SheetMode } from '../constraints/helpers/clueSheets.js';

// Localized captions belong to the external file format.
function captions(mode: SheetMode, side: number): readonly string[] {
  if (mode === 'distribute-hints') return ['配るヒント'];
  if (mode === 'shift-hints') return ['移動前の数字'];
  if (mode === 'assemble-tiles') return sheetLabels(mode, side).map(value => 'タイル ' + value);
  if (mode === 'restore-photo') return sheetLabels(mode, side).map((_, i) => '写真' + (i + 1));
  return sheetLabels(mode, side);
}

function matchGrey(grey: unknown, clues: SheetClue[], n: number) {
  if (!Array.isArray(grey) || grey.length !== clues.length) return false;
  const remaining = new Set(clues.map(([y, x]) => y * n + x));
  for (const pos of grey) {
    if (!Array.isArray(pos) || pos.length !== 2 ||
        !pos.every(v => Number.isInteger(v) && v >= 0 && v < n) ||
        !remaining.delete(pos[0] * n + pos[1])) return false;
  }
  return !remaining.size;
}

function pieceMask(h: number, w: number, grey: unknown, limit: number) {
  if (![h, w].every(v => Number.isInteger(v) && v > 0 && v <= limit) ||
      !Array.isArray(grey) || grey.length >= h * w) throw Error('Invalid piece size');
  const mask = filledMask(h, w);
  for (const pos of grey) {
    if (!Array.isArray(pos) || pos.length !== 2 || !pos.every(Number.isInteger) || !mask[pos[0]]?.[pos[1]])
      throw Error('Invalid excluded cell');
    mask[pos[0]][pos[1]] = false;
  }
  return mask;
}

function exclusions(mask: boolean[][]) {
  return mask.flatMap((row, y) => row.flatMap((inside, x) => inside ? [] : [[y, x]]));
}

function positionHint(title: string, rank: number) {
  return '上から' + rank + '枚目は' + title + '。';
}

function orderedDiagrams(items: unknown[], titles: readonly string[]) {
  const panels = [], ranks = new Map<string, number>();
  const hints = new Map<string, [string, number]>();
  for (const title of titles) for (let rank = 1; rank <= titles.length; rank++)
    hints.set(positionHint(title, rank), [title, rank]);
  for (const item of items) {
    if (!item || typeof item !== 'object' || !('k' in item) || item.k !== 'label') {
      panels.push(item);
      continue;
    }
    const { c, v, t } = item as Record<string, unknown>;
    const match = typeof t === 'string' && hints.get(t);
    if (!match || ranks.has(match[0]) || !Array.isArray(c) || c.length || v !== 0 || Object.keys(item).length !== 4)
      throw Error('Invalid sheet position');
    ranks.set(...match);
  }
  return { panels, ranks };
}

export function readSheets(mode: SheetMode, side: number, items: unknown[]): ClueSheet[] {
  const n = sheetModes[mode].extent(side);
  const piece = mode === 'translate-pieces', tile = mode === 'assemble-tiles';
  const titles = captions(mode, side), plain = mode === 'shift-hints', photo = mode === 'restore-photo';
  const stacked = mode === 'overlay-perforations';
  const { panels, ranks } = stacked ? orderedDiagrams(items, titles) : { panels: items, ranks: undefined };
  if (panels.length !== titles.length) throw Error('Unexpected diagram count');
  const sheets = Array.from(panels, (item, index): ClueSheet => {
    if (!item || typeof item !== 'object' || Object.keys(item).length !== 4) throw Error('Invalid diagram');
    const { k, c, v, t } = item as Record<string, unknown>;
    if (k !== 'panel' || v !== 0 || !Array.isArray(c) || c.length || typeof t !== 'string')
      throw Error('Unexpected diagram fields');
    const panel = JSON.parse(t);
    const fields = plain ? ['title', 'h', 'w', 'clues'] :
      tile ? ['title', 'h', 'w', 'clues', 'black'] :
      photo ? ['title', 'h', 'w', 'clues', 'grey'] : ['title', 'h', 'w', 'clues', 'grey', 'black', 'marks'];
    if (!panel || typeof panel !== 'object' || Object.keys(panel).length !== fields.length ||
        !fields.every(field => Object.hasOwn(panel, field)) || panel.title !== titles[index] ||
        (!piece && (panel.h !== n || panel.w !== n)) || !Array.isArray(panel.clues) || panel.clues.length > n * n)
      throw Error('Unexpected diagram size or fields');
    const clues = Array.from(panel.clues, (raw: unknown): SheetClue => {
      if (!Array.isArray(raw) || raw.length !== 3 || !Array.isArray(raw[2]) ||
          !raw[2].every((v: number) => Number.isInteger(v) && v >= 0 && v <= 8))
        throw Error('Invalid diagram clue');
      return [raw[0], raw[1], [...raw[2]].sort().join('')];
    });
    if (plain) return { clues };
    if (tile) return { clues, black: panel.black };
    if (photo) {
      if (!matchGrey(panel.grey, clues, n)) throw Error('Photo clues must match the grey cells');
      return { clues };
    }
    if (!Array.isArray(panel.marks) || panel.marks.length > 1 || !Array.isArray(panel.black) || panel.black.length)
      throw Error('Unexpected diagram decoration');
    if (stacked) {
      if (panel.marks.length) throw Error('Unexpected sheet mark');
      const rank = ranks?.get(titles[index]);
      return { clues, holes: panel.grey, ...(rank !== undefined && { rank }) };
    }
    if (piece) {
      if (panel.marks.length) throw Error('Unexpected piece mark');
      return { clues, mask: pieceMask(panel.h, panel.w, panel.grey, n) };
    }
    if (!Array.isArray(panel.grey) || panel.grey.length) throw Error('Unexpected grey cells');
    if (!panel.marks.length) return { clues };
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
  const n = sheetModes[mode].extent(side);
  const titles = captions(mode, side);
  const hints = sheets.flatMap(({ rank }, index) => rank === undefined ? [] :
    [{ k: 'label', c: [], v: 0, t: positionHint(titles[index], rank) }]);
  const panels = sheets.map(({ clues, corner, mask, black, holes }, index) => {
    const marks = corner ? [[corner.startsWith('n') ? 0 : n - 1, corner.endsWith('w') ? 0 : n - 1, '★']] : [];
    const t = JSON.stringify({ title: titles[index], h: mask?.length ?? n, w: mask?.[0].length ?? n,
      ...(black && { black }),
      clues: clues.map(([y, x, digits]) => [y, x, Array.from(digits, Number)]),
      ...(mode === 'restore-photo' ? { grey: clues.map(([y, x]) => [y, x]) }
        : mode !== 'shift-hints' && !black && { grey: mask ? exclusions(mask) : holes ?? [], black: [], marks }) });
    return { k: 'panel', c: [], v: 0, t };
  });
  return [...hints, ...panels];
}
