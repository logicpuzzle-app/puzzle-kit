// The collection stores A as 1 and uses 0 for a cell without a letter.
// Keep this alphabet stable even if the editor shows only the letters in use.
export const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export type LetterSide = 'black' | 'white';

export function letterValue(mark: string) {
  if (!/^[A-Z]$/.test(mark)) throw Error('Invalid letter');
  return alphabet.indexOf(mark) + 1;
}

export const letterSpec = (letters: LetterSide) => ({ letters, min: 1, marks: ['0', '?', ...alphabet] });
