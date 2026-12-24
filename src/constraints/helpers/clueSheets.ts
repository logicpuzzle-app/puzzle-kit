import { readRuns } from './runValues.js';

/** The sheets supply clues for one board. The star is attached to a corner
 * of a piece, so resizing the piece preserves the corner, not the old slot. */
export const sheetModes = {
  'overlay-perforations': { extent: (n: number) => n / 2, corner: false, sizes: Object.freeze([8, 10]),
    resizeError: 'ruleDb.losesHoles', label: 'ruleDb.sheetStack', hint: 'ruleDb.stackHint' },
  'distribute-hints': { extent: (n: number) => n / 2, corner: false, sizes: Object.freeze([6, 8]),
    resizeError: 'ruleDb.losesSource', label: 'ruleDb.distributedClues', hint: 'ruleDb.distributionHint' },
  'assemble-tiles': { extent: () => 2, corner: false, sizes: Object.freeze([4, 6, 8]),
    resizeError: 'ruleDb.losesTile', label: 'ruleDb.coloredTiles', hint: 'ruleDb.tileHint' },
  'translate-pieces': { extent: (n: number) => n, corner: false, sizes: Object.freeze([4, 6]),
    resizeError: 'ruleDb.losesPiece', label: 'ruleDb.slidingPieces', hint: 'ruleDb.slidingHint' },
  'restore-photo': { extent: (n: number) => Math.floor(n / 2) + 1, corner: false, sizes: Object.freeze([4, 5, 6]),
    resizeError: 'ruleDb.losesPhoto', label: 'ruleDb.cornerPhotos', hint: 'ruleDb.photosHint' },
  'shift-hints': { extent: (n: number) => n, corner: false, sizes: Object.freeze([6, 8, 10]),
    resizeError: 'ruleDb.losesDistance', label: 'ruleDb.beforeMoving', hint: 'ruleDb.moveDigitsHint' },
  'overlay-three': { extent: (n: number) => n, corner: false, sizes: Object.freeze([4, 6]),
    resizeError: 'ruleDb.losesSheet', label: 'ruleDb.overlays', hint: 'ruleDb.overlayHint' },
  'assemble-pieces': { extent: (n: number) => n / 2, corner: true, sizes: Object.freeze([4, 6]),
    resizeError: 'ruleDb.losesSheet', label: 'ruleDb.rotatingPieces', hint: 'ruleDb.rotatingHint' },
} as const;
export type SheetMode = keyof typeof sheetModes;
export function isSheetMode(value: unknown): value is SheetMode {
  return typeof value === 'string' && Object.hasOwn(sheetModes, value);
}
export type SheetClue = [row: number, col: number, digits: string];
export type PieceCorner = 'nw' | 'ne' | 'sw' | 'se';
export type ClueSheet = { clues: SheetClue[]; corner?: PieceCorner; mask?: boolean[][]; black?: [row: number, col: number][]; holes?: [row: number, col: number][]; rank?: number };
export function sheetLabels(mode: SheetMode, side: number): readonly string[] {
  if (mode === 'assemble-tiles') {
    if (!sheetModes[mode].sizes.includes(side)) return [];
    return Array.from({ length: side * side / 4 }, (_, i) => String(i + 1));
  }
  return mode === 'shift-hints' || mode === 'distribute-hints' ? ['A'] : ['A', 'B', 'C', 'D'];
}

export function cornerAt(n: number, y: number, x: number): PieceCorner | undefined {
  if ((y !== 0 && y !== n - 1) || (x !== 0 && x !== n - 1)) return;
  return y === 0 ? x === 0 ? 'nw' : 'ne' : x === 0 ? 'sw' : 'se';
}

export function validSheetDigitGroup(digits: unknown, mode: SheetMode, n: number, y: number, x: number): digits is string {
  if (mode === 'shift-hints') {
    // The numbers are distances until they reach a common destination.
    // They need not form a possible ring at their starting cell.
    const limit = Math.max(y, x, n - 1 - y, n - 1 - x);
    return typeof digits === 'string' && /^[1-8]{1,4}$/u.test(digits) &&
      digits.split('').sort().join('') === digits && Number(digits.at(-1)) <= limit;
  }
  return typeof digits === 'string' && /^[0-8]{1,4}$/u.test(digits) &&
    readRuns(digits, 'ring-runs', 8)?.sort().join('') === digits;
}

export function filledMask(rows: number, cols: number): boolean[][] {
  return Array.from({ length: rows }, () => Array<boolean>(cols).fill(true));
}

function validMask(mask: unknown, side: number): mask is boolean[][] {
  if (!Array.isArray(mask) || !mask.length || mask.length > side) return false;
  const cols = mask[0]?.length;
  let nonempty = false;
  for (const row of mask) {
    if (!Array.isArray(row) || !cols || cols > side || row.length !== cols) return false;
    for (const inside of row) {
      if (typeof inside !== 'boolean') return false;
      if (inside) nonempty = true;
    }
  }
  return nonempty;
}

// Edits to a piece use its own frame. Keep the top left of that frame
// fixed and decline a crop which would discard a clue or the whole piece.
export function resizedMask(sheet: ClueSheet, rows: number, cols: number, side: number): boolean[][] | undefined {
  if (!sheet.mask || ![rows, cols].every(v => Number.isInteger(v) && v > 0 && v <= side) ||
      sheet.clues.some(([y, x]) => y >= rows || x >= cols)) return;
  const mask = Array.from({ length: rows }, (_, y) =>
    Array.from({ length: cols }, (_, x) => sheet.mask?.[y]?.[x] ?? true));
  return validMask(mask, side) ? mask : undefined;
}

export function emptySheets(mode: SheetMode, side: number = sheetModes[mode].sizes[0]): ClueSheet[] {
  if (mode === 'overlay-perforations') return sheetLabels(mode, side).map(() => ({ clues: [], holes: [] }));
  if (mode === 'assemble-tiles') return sheetLabels(mode, side).map(() => ({ clues: [], black: [] }));
  if (mode === 'translate-pieces') return sheetLabels(mode, side).map(() => ({
    clues: [], mask: filledMask(side / 2, side / 2),
  }));
  return sheetLabels(mode, side).map((_, i) => sheetModes[mode].corner && !i ? { clues: [], corner: 'nw' } : { clues: [] });
}

export function validSheets(mode: SheetMode, sheets: unknown, side: number): sheets is ClueSheet[] {
  const format = sheetModes[mode], n = format.extent(side);
  if (!format.sizes.includes(side) || !Array.isArray(sheets) || sheets.length !== sheetLabels(mode, side).length) return false;
  let stars = 0;
  const ranks = new Set<number>();
  for (const sheet of sheets) {
    if (!sheet || typeof sheet !== 'object' || Array.isArray(sheet) ||
        !Array.isArray(sheet.clues) || sheet.clues.length > n * n ||
        Object.keys(sheet).some(k => k !== 'clues' && k !== 'corner' && k !== 'mask' && k !== 'black' && k !== 'holes' && k !== 'rank')) return false;
    if (mode === 'translate-pieces') {
      if (!validMask(sheet.mask, n)) return false;
    } else if (Object.hasOwn(sheet, 'mask')) return false;
    if (Object.hasOwn(sheet, 'corner')) {
      if (!format.corner || !['nw', 'ne', 'sw', 'se'].includes(sheet.corner)) return false;
      stars++;
    }
    const occupied = new Set<number>();
    const perforated = mode === 'overlay-perforations';
    if (Object.hasOwn(sheet, 'rank')) {
      if (!perforated || !Number.isInteger(sheet.rank) || sheet.rank < 1 || sheet.rank > sheets.length || ranks.has(sheet.rank)) return false;
      ranks.add(sheet.rank);
    }
    if (Object.hasOwn(sheet, 'holes') !== perforated || Object.hasOwn(sheet, 'black') !== (mode === 'assemble-tiles')) return false;
    if (perforated || mode === 'assemble-tiles') {
      const marks = perforated ? sheet.holes : sheet.black;
      if (!Array.isArray(marks) || marks.length > n * n) return false;
      for (const pos of marks) {
        if (!Array.isArray(pos) || pos.length !== 2) return false;
        const [y, x] = pos;
        if (![y, x].every(v => Number.isInteger(v) && v >= 0 && v < n) || occupied.has(y * n + x)) return false;
        occupied.add(y * n + x);
      }
    }
    for (const clue of sheet.clues) {
      if (!Array.isArray(clue) || clue.length !== 3) return false;
      const [y, x, digits] = clue;
      if (![y, x].every(c => Number.isInteger(c) && c >= 0 && c < n) ||
          (sheet.mask && !sheet.mask[y]?.[x]) || occupied.has(y * n + x) || (sheet.corner && sheet.corner === cornerAt(n, y, x)) ||
          !validSheetDigitGroup(digits, mode, n, y, x)) return false;
      occupied.add(y * n + x);
    }
  }
  return stars === Number(format.corner);
}

/** Leave the order of the remaining tiles intact. Only empty trailing tiles can be removed. */
export function resizedSheets(mode: SheetMode, sheets: unknown, from: number, to: number): ClueSheet[] | undefined {
  if (!validSheets(mode, sheets, from) || !sheetModes[mode].sizes.includes(to)) return;
  if (from === to) return sheets;
  if (mode !== 'assemble-tiles') return validSheets(mode, sheets, to) ? sheets : undefined;
  const count = sheetLabels(mode, to).length;
  if (sheets.slice(count).some(sheet => sheet.black?.length || sheet.clues.length)) return;
  return [...sheets.slice(0, count), ...emptySheets(mode, to).slice(sheets.length)];
}

export function copySheets(sheets: ClueSheet[]): ClueSheet[] {
  return sheets.map(sheet => ({
    ...sheet, clues: sheet.clues.map(([y, x, digits]) => [y, x, digits]),
    ...(sheet.holes && { holes: sheet.holes.map(([y, x]): [number, number] => [y, x]) }),
    ...(sheet.black && { black: sheet.black.map(([y, x]): [number, number] => [y, x]) }),
    ...(sheet.mask && { mask: sheet.mask.map(row => [...row]) }),
  }));
}

/** This diagram supplies one clue per printed position. The mask is
 * in local, rectangular workspace order. Positions repeat across
 * subgrids. A clue cannot have more than one fixed destination. */
export function validDestinations(side: number, sheets?: ClueSheet[], mask?: readonly boolean[]) {
  const mode = 'distribute-hints';
  if (!validSheets(mode, sheets, side) || mask?.length !== side * side) return false;
  const n = sheetModes[mode].extent(side);
  const free = new Set(sheets[0].clues.map(([y, x]) => y * n + x));
  return mask.every((marked, slot) => !marked ||
    free.delete((Math.floor(slot / side) % n) * n + slot % n));
}
