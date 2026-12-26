/** Puzz.link and the public SDK number the four room signs from one. */
export const pairedSigns = ['○', '△', '□'] as const;
export const roomSigns = [...pairedSigns, '◇'] as const;
export type RoomSign = typeof roomSigns[number];
export const signNames = ['circle', 'triangle', 'square', 'diamond'] as const;

export function roomSign(value: string) {
  return roomSigns.findIndex(s => s === value) + 1;
}

export function sampleSign(value: string) {
  const i = signNames.findIndex(name => name === value);
  if (i < 0) throw Error('Invalid room sign');
  return roomSigns[i];
}
