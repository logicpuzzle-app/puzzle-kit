/** The solver reserves 0 for white. The secondary fill is a white mark,
 * never an extra wall color. Keep its spelling compatible with saved games. */
export const wallColors = ['#cfcfcf', '#000000', '#999999'] as const;

export function wallValue({ displayMode, color }: { displayMode?: string; color: string }) {
  if (displayMode === 'dot') return 0;
  if (displayMode !== undefined && displayMode !== 'fill') throw Error('Invalid wall mark');
  const index = wallColors.findIndex(c => c === color.toLowerCase());
  if (index < 0) throw Error('Unknown wall color');
  return index;
}
