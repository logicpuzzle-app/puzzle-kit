import type { Settings } from './settings';

type Layout = 'normal' | 'circle' | 'corner' | 'compass' | 'tapa' | 'arrow';

// Keep the point size and a single editable text run when fitting a number.
export function digitStyle(value: string, size: number, settings: Settings, layout: Layout, maxWidth?: number) {
  const text = settings.fullWidthDigits
    ? value.replace(/[0-9]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0))
    : value;
  if (!/^\d+$/.test(value)) return { text };
  // A narrow 1 leaves extra space for the neighbouring digit inside a circle.
  const tightPair = settings.fullWidthDigits && layout === 'circle' && value.length === 2 && value.includes('1');
  const advance = settings.fullWidthDigits ? (tightPair ? 0.56 : 0.68) : 0.63;
  const spacing = settings.fullWidthDigits && value.length > 1 ? (advance - 1) * size : 0;
  const scaleX = maxWidth && value.length > 1
    ? Math.min(layout === 'circle' ? 0.85 : 1, maxWidth / (size * advance * value.length))
    : 1;
  const offset = tightPair && value !== '11' ? (value[0] === '1' ? -0.04 : 0.04) * size * scaleX : 0;
  let outline = settings.digitOutline;
  if (settings.autoDigitOutline) {
    // Give white corner numbers on black triangles a heavier outline.
    switch (layout) {
      case 'circle':
      case 'compass':
        outline = 0;
        break;
      case 'corner':
        outline = size * 0.054;
        break;
      case 'tapa':
        outline = size * 0.01;
        break;
      case 'arrow':
        outline = size * 0.0125;
        break;
    }
  }
  return { text, spacing, outline, scaleX, offset };
}
