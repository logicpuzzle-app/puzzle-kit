import type { PuzzleElements } from '../../types';

export function circledCells(problem: PuzzleElements) {
  return new Set(Object.values(problem.numbers).filter(n => n.position === 'center').map(n => n.cellId));
}

// White cells with digits and black walls use the same two solver
// layers. The board can require a complete range or just distinct digits.
export type WhiteCount = 'whiteDigits' | 'distinctDigits';
export const usesWhiteDigits = (field: unknown): field is WhiteCount =>
  field === 'whiteDigits' || field === 'distinctDigits';

export function neededDigit(clue: string) {
  const text = clue.startsWith('text:') ? clue.slice(5) : clue;
  return text === '○' ? 0 : Math.max(...text.split(',').map(Number));
}

export function whiteSymbols(max: number) {
  if (!Number.isInteger(max) || max < 1 || max > 5) throw Error('Invalid white digit range');
  return '12345'.slice(0, max);
}

/** Sums are ordered. The zero by itself denotes an entirely shaded
 * line. Each positive group consumes distinct digits and needs a gap
 * before the next group. Five digits give just 31 non-empty subsets. */
export function readWhiteSums(raw: string, length: number) {
  const text = raw.normalize('NFKC').trim();
  if (text === '0') return '0';
  if (!/^[1-9]\d?(?:(?:\s*[,、]\s*|\s+)[1-9]\d?)*$/u.test(text)) return null;
  const sums = text.split(/[,、\s]+/u).map(Number);
  if (sums.length * 2 - 1 > length || sums.reduce((s, n) => s + n, 0) > 15) return null;
  const fits = (index: number, used: number, space: number): boolean => {
    if (index === sums.length) return true;
    for (let mask = 1; mask < 32; mask++) {
      if (mask & used) continue;
      let sum = 0, size = 0;
      for (let i = 0; i < 5; i++) if (mask & (1 << i)) { sum += i + 1; size++; }
      if (sum === sums[index] && size <= space && fits(index + 1, used | mask, space - size)) return true;
    }
    return false;
  };
  return fits(0, 0, length - sums.length + 1) ? sums.join(',') : null;
}
