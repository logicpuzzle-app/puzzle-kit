import { algorithm } from './runtime.js';

export type Measure = 'area' | 'activeCells' | 'halfSide' | 'pathDistance' | 'distance' | 'visibleCells' | 'cornerSpan' |
  'longSide' | 'blockDigits' | 'blockSum' | 'alphabetLimit' | 'positionSum' | 'sandwich' | 'lineStars' | 'lineHoles' | 'lineDigits' | { fixed: number };

/** Negative means unavailable. Zero is a valid clue in several formats. */
export function upperBound(kind: Measure, h: number, w: number, blocked = 0) {
  return algorithm<number>({ bound: { kind, h, w, blocked } }) ?? -1;
}
