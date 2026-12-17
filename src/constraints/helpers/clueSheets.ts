import { readRuns } from './runValues.js';

/** The sheets supply clues for one board. The star is attached to a corner
 * of a piece, so resizing the piece preserves the corner, not the old slot. */
export const sheetModes = {
  'overlay-three': { divisor: 1, corner: false, sizes: Object.freeze([4, 6]),
    label: 'ruleDb.overlays', hint: 'ruleDb.overlayHint' },
  'assemble-pieces': { divisor: 2, corner: true, sizes: Object.freeze([4, 6]),
    label: 'ruleDb.rotatingPieces', hint: 'ruleDb.rotatingHint' },
} as const;
export type SheetMode = keyof typeof sheetModes;
export function isSheetMode(value: unknown): value is SheetMode {
  return typeof value === 'string' && Object.hasOwn(sheetModes, value);
}
export type SheetClue = [row: number, col: number, digits: string];
export type PieceCorner = 'nw' | 'ne' | 'sw' | 'se';
export type ClueSheet = { clues: SheetClue[]; corner?: PieceCorner };
export const sheetLabels = ['A', 'B', 'C', 'D'] as const;

export function cornerAt(n: number, y: number, x: number): PieceCorner | undefined {
  if ((y !== 0 && y !== n - 1) || (x !== 0 && x !== n - 1)) return;
  return y === 0 ? x === 0 ? 'nw' : 'ne' : x === 0 ? 'sw' : 'se';
}

export function validSheetDigitGroup(digits: unknown): digits is string {
  return typeof digits === 'string' && /^[0-8]{1,4}$/u.test(digits) &&
    readRuns(digits, 'ring-runs', 8)?.sort().join('') === digits;
}

export function emptySheets(mode: SheetMode): ClueSheet[] {
  return sheetLabels.map((_, i) => sheetModes[mode].corner && !i ? { clues: [], corner: 'nw' } : { clues: [] });
}

export function validSheets(mode: SheetMode, sheets: unknown, side: number): sheets is ClueSheet[] {
  const format = sheetModes[mode], n = side / format.divisor;
  if (!format.sizes.includes(side) || !Array.isArray(sheets) || sheets.length !== sheetLabels.length) return false;
  let stars = 0;
  for (const sheet of sheets) {
    if (!sheet || typeof sheet !== 'object' || Array.isArray(sheet) ||
        !Array.isArray(sheet.clues) || sheet.clues.length > n * n ||
        Object.keys(sheet).some(k => k !== 'clues' && k !== 'corner')) return false;
    if (Object.hasOwn(sheet, 'corner')) {
      if (!format.corner || !['nw', 'ne', 'sw', 'se'].includes(sheet.corner)) return false;
      stars++;
    }
    const occupied = new Set<number>();
    for (const clue of sheet.clues) {
      if (!Array.isArray(clue) || clue.length !== 3) return false;
      const [y, x, digits] = clue;
      if (![y, x].every(c => Number.isInteger(c) && c >= 0 && c < n) ||
          occupied.has(y * n + x) || (sheet.corner && sheet.corner === cornerAt(n, y, x)) ||
          !validSheetDigitGroup(digits)) return false;
      occupied.add(y * n + x);
    }
  }
  return stars === Number(format.corner);
}

export function copySheets(sheets: ClueSheet[]): ClueSheet[] {
  return sheets.map(sheet => ({ ...sheet, clues: sheet.clues.map(([y, x, digits]) => [y, x, digits]) }));
}
