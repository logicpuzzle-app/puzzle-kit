import type { NumberElement } from '../../types';

/** Keep long decimal entries inside their cell in both play and preview.
 * Other canvas tools retain their selected text size. */
export function digitSize(num: NumberElement, cellSize: number, fitDigits: boolean) {
  const scale = num.size === 'large' ? 0.7 : num.size === 'small' ? 0.3 : 0.5;
  if (fitDigits && num.position === 'center' && /^\d{3,}$/.test(num.value)) {
    return cellSize * Math.min(scale, 1.35 / num.value.length);
  }
  return cellSize * scale;
}
