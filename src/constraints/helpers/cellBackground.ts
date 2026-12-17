import { hasWallCaption } from './runValues.js';

export const grayClueColor = '#d4d4d4';
export type Background = 'reserved' | 'fixed-white' | 'candidate-count' | 'enclosed' | 'clue-color' | 'wall-color';

export function needsNumber(mode?: Background) {
  return mode === 'clue-color' || mode === 'wall-color';
}

export function acceptsBackground(mode: Background | undefined, clue: unknown) {
  if (!needsNumber(mode)) return true;
  return typeof clue === 'string' && !!clue && !(mode === 'wall-color' && hasWallCaption(clue));
}

export function fixesWhiteCell(background?: Background) {
  return background === 'reserved' || background === 'fixed-white' || background === 'enclosed';
}
