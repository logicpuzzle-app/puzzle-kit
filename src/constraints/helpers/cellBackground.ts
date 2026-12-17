export const grayClueColor = '#d4d4d4';
export type Background = 'fixed-white' | 'candidate-count' | 'enclosed' | 'clue-color';

export function fixesWhiteCell(background?: Background) {
  return background === 'fixed-white' || background === 'enclosed';
}
