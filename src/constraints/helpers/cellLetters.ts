// The collection encodes a letter as its one-based index in the
// declared alphabet. Zero always means that no letter was entered.
export const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const lineAlphabet = 'DORW';
export type LetterSide = 'black' | 'white';

export function letterSet(count?: number) {
  return count === undefined ? alphabet : lineAlphabet.slice(0, count);
}

export function letterValue(mark: string, symbols = alphabet) {
  if (mark.length !== 1 || !symbols.includes(mark)) throw Error('Invalid character');
  return symbols.indexOf(mark) + 1;
}

export function requiredLetters(text: string) {
  let count = 0;
  for (const c of text) count = Math.max(count, lineAlphabet.indexOf(c) + 1);
  return count;
}

export const letterSpec = (letters: LetterSide, counted = false) => ({
  letters, min: 1, marks: ['0', '?', ...(counted ? lineAlphabet : alphabet)],
  ...(counted && { limit: 'lineLetters' as const }),
});
