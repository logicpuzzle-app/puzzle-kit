import { fitsReading } from '../../algorithms/clues.js';
import type { Polygon } from './polygonBoards.js';

export function areaRuns(raw: string) {
  if (/[^0-9０-９.．,，、·\s]/u.test(raw)) return null;
  const parts = raw.normalize('NFKC').trim().split(/\s*[,、·]\s*|\s+/u);
  if (parts.length > 8 || !parts.every(p => /^[0-8](?:\.\d{1,2})?$/.test(p))) return null;
  const hundredths = parts.map(part => {
    const [whole, fraction = ''] = part.split('.');
    return Number(whole + fraction.padEnd(2, '0'));
  });
  return fitsReading({ hundredths }) ? parts.map(Number) : null;
}

export function printedAreas(faces: readonly Pick<Polygon, 'span'>[], hint: (index: number) => string | undefined) {
  const text = new Map<number, string>(), legend: string[] = [];
  for (const [i, { span }] of faces.entries()) {
    const value = hint(i);
    if (!value?.includes('.')) continue;
    const caption = value.replaceAll(',', ' ');
    const capacity = span === 2 ? 5 : span === 1 ? 3 : 2;
    if (caption.length <= capacity) {
      text.set(i, caption);
    } else {
      const k = legend.length;
      const key = String.fromCharCode(65 + k % 26) + (k < 26 ? '' : Math.floor(k / 26) + 1);
      text.set(i, key);
      legend.push(key + ' = ' + caption);
    }
  }
  return { text, legend };
}
