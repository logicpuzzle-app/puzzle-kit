import { isGridTransfer, type GridTransfer } from './gridTransfer.js';
import { hasWallCaption } from './runValues.js';

export const grayClueColor = '#d4d4d4';
export type Background = GridTransfer | 'hint-site' | 'allowed' | 'reserved' | 'fixed-white' | 'candidate-count' | 'enclosed' | 'clue-color' | 'wall-color';

export function needsNumber(mode?: Background) {
  return mode === 'clue-color' || mode === 'wall-color';
}

export function acceptsBackground(mode: Background | undefined, clue: unknown) {
  if (!needsNumber(mode)) return true;
  return typeof clue === 'string' && !!clue && !(mode === 'wall-color' && hasWallCaption(clue));
}

export function fixesWhiteCell(background?: Background) {
  return isGridTransfer(background) || background === 'reserved' || background === 'hint-site' || background === 'fixed-white' || background === 'enclosed';
}

/** A positive mask permits shading only on marked cells. A reservation
 * fixes the marked cells themselves to white. Other backgrounds are clues. */
export function lockedByBackground(mode: Background | undefined, marked: boolean) {
  return mode === 'allowed' ? !marked : fixesWhiteCell(mode) && marked;
}
