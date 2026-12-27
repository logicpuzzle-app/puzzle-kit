/** Numeric order of directional markers in the public solver-kit format.
 * Goals are fixed clues. A question is an unset direction, never a goal. */
export const roomArrows = ['↑', '↓', '←', '→'] as const;
export const goal = '●';
export const directionClues = [...roomArrows, goal, '?'] as const;
export const directionNames = ['up', 'down', 'left', 'right'] as const;
export const sdkArrows = ['arrowUp', 'arrowDown', 'arrowLeft', 'arrowRight'] as const;
export const roomDirection = (value: string) => directionClues.findIndex(mark => mark === value) + 1;

export function sampleDirection(value: unknown) {
  if (value === 'goal') return goal;
  if (value === '?') return value;
  const i = directionNames.findIndex(name => name === value);
  if (i < 0) throw Error('Invalid room direction');
  return roomArrows[i];
}
