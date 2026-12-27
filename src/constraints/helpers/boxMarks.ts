/** A count and a mandatory cover always have a direction. Boxes and
 * forbidden squares never have one. An unknown count has no effect. */
export function boxMark(value: string, direction: number = 0) {
  if (typeof value !== 'string' || !Number.isInteger(direction) || direction < 0 || direction > 4) return;
  if (value === 'box' || value === 'wall') return direction ? undefined : value;
  if (value === '?') return -1;
  if (direction === 0) return;
  if (value === '∞') return -2;
  if (/^(?:0|[1-9]\d{0,3})$/.test(value) && Number(value) <= 4095) return Number(value);
}
