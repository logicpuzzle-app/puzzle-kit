import type { Settings } from './settings';

type Layout = 'normal' | 'circle' | 'corner' | 'compass' | 'tapa' | 'arrow';

// Penpa input stays in ASCII. Keep a multi-digit number in one text run
// and reduce the advance of the 1 em IPA full-width figures to 0.68 em.
export const fullWidthAdvance = 0.68;

export function digitStyle(value: string, size: number, settings: Settings, layout: Layout) {
  const text = settings.fullWidthDigits
    ? value.replace(/[0-9]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0))
    : value;
  if (!/^\d+$/.test(value)) return { text };
  const spacing = settings.fullWidthDigits && value.length > 1 ? (fullWidthAdvance - 1) * size : 0;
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
  return { text, spacing, outline };
}
