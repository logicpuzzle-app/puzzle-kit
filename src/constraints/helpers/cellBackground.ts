export const grayClueColor = '#d4d4d4';
export type Background = 'fixed-white' | 'candidate-count' | 'enclosed';

export function fixesWhiteCell(background?: Background) {
  return background === 'fixed-white' || background === 'enclosed';
}
