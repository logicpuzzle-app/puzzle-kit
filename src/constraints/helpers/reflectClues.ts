/** Labels use the open sides of a reflector, in the same vocabulary as
 * the examples. SDK codes refer to the opposite, solid triangle. */
export const mirrorTypes = ['bend-rd', 'bend-dl', 'bend-ur', 'bend-lu', 'junction'] as const;
export type Mirror = typeof mirrorTypes[number];

export const mirrorCodes: Record<Mirror, string> = {
  'bend-ur': '1', 'bend-lu': '2', 'bend-dl': '3', 'bend-rd': '4', junction: '5',
};

export function mirrorClue(value?: string | null) {
  if (!value || typeof value !== 'string') return;
  const [name, digits, ...rest] = value.split('/');
  const mark = mirrorTypes.find(key => key === name);
  if (!mark || rest.length) return;
  if (digits === undefined) return { mark };
  if (mark === 'junction' || !/^[1-9]\d*$/.test(digits) || !Number.isSafeInteger(Number(digits))) return;
  return { mark, length: Number(digits) };
}

export function setMirror(value: string | null, mark: Mirror) {
  const previous = mirrorClue(value);
  return mark === 'junction' || !previous?.length ? mark : mark + '/' + previous.length;
}

export function eraseMirrorDigit(value: string) {
  const clue = mirrorClue(value);
  if (!clue?.length) return '';
  return clue.length < 10 ? clue.mark : value.slice(0, -1);
}
