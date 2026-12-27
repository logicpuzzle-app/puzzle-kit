import { fitsReading } from '../../algorithms/clues.js';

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
  if (!/^(?:0|[1-9]\d?(?:(?:\s*[,、]\s*|\s+)[1-9]\d?){0,4})$/u.test(text)) return null;
  const values = text.split(/[,、\s]+/u).map(Number);
  return fitsReading({ whiteSums: { values, length } }) ? values.join(',') : null;
}
