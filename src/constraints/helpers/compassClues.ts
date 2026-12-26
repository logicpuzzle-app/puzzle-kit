/** Clockwise from the top. A field containing '?' has no count. */
export const emptyCompass = '?,?,?,?';
export const compassDirections = ['up', 'right', 'down', 'left'] as const;

export function compassCounts(text: string) {
  if (typeof text !== 'string') return;
  const parts = text.split(',');
  if (parts.length !== 4 || parts.some(s => s !== '?' &&
      (!/^(?:0|[1-9]\d{0,3})$/.test(s) || Number(s) > 4095))) return;
  return parts.map(s => s === '?' ? -1 : Number(s));
}
