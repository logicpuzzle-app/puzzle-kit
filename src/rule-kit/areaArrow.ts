import type { NumberElement } from '../types/index.js';
import { rays } from '../constraints/helpers/rays.js';
import type { PenpaDirection } from '../utils/directionalClue.js';

export const areaDirections: readonly PenpaDirection[] = [0, 1, 4, 2, 3];
export const rayName = (direction: PenpaDirection) => rays[direction].name || 'none';

// Match the installed tool's input vocabulary. A syntactically valid number
// may still be impossible for a given region. The rule worker decides that.
export function areaValue(value: string) {
  return value === '?' || /^(0|[1-9]\d*)$/.test(value) && Number(value) <= 0xfff;
}

export function readAreaArrow(clue: unknown) {
  if (typeof clue !== 'string') return;
  const [name, value, extra] = clue.split(':');
  const direction = areaDirections.find(d => rayName(d) === name);
  if (extra !== undefined || direction === undefined || !value || !areaValue(value)) return;
  return { direction, value };
}

export function areaArrowKey({ direction, angle, value }: Pick<NumberElement, 'direction' | 'angle' | 'value'>) {
  if (direction === undefined || !areaDirections.includes(direction) || angle != null ||
      typeof value !== 'string' || !areaValue(value)) throw Error('Invalid area arrow');
  return rayName(direction) + ':' + value;
}
