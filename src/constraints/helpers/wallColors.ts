import type { BoardCount } from './boardCounts.js';

// One answer symbol encodes white, a plain wall cell or a marked wall
// cell. A plain cell is still eligible for a mark while checking progress.
const lineMarkers = {
  lineStars: { kind: 'star', symbols: ['cross', 'square-filled', 'star-filled'] },
  lineHoles: { kind: 'hole', symbols: ['cross', 'square-filled', 'circle'] },
} as const;

export function lineMarker(field?: BoardCount) {
  return field === 'lineStars' || field === 'lineHoles' ? lineMarkers[field] : undefined;
}

/** The solver reserves 0 for white. The secondary fill is a white mark,
 * never an extra wall color. Keep its spelling compatible with saved games. */
export const wallColors = ['#cfcfcf', '#000000', '#999999'] as const;

// In the answer layer, 0 explicitly marks white, ? fixes the wall
// without committing to a digit, and no entry leaves both fields open.
export function usesWallDigits(ring?: string) {
  return ring === 'weighted-shades' || ring === 'line-digits' || ring === 'domino-values';
}

export function wallDigitMax(ring?: string, lineDigits?: number) {
  if (ring === 'domino-values') return 3;
  if (ring === 'line-digits') return lineDigits ?? 5;
  return wallDigits.max;
}

export const wallDigits = { min: 1, max: 8, marks: ['0', '?'] } as const;

export const wallCircles = ['cross', 'circle-filled', 'circle'] as const;

export function circleValue({ pointType, symbolType }: { pointType?: string; symbolType: string }) {
  const value = wallCircles.findIndex(shape => shape === symbolType);
  if (pointType !== 'cell' || value < 0) throw Error('Invalid wall circle');
  return value;
}

export function wallValue({ displayMode, color }: { displayMode?: string; color: string }) {
  if (displayMode === 'dot') return 0;
  if (displayMode !== undefined && displayMode !== 'fill') throw Error('Invalid wall mark');
  const index = wallColors.findIndex(c => c === color.toLowerCase());
  if (index < 0) throw Error('Unknown wall color');
  return index;
}
