import { fitsReading } from '../../algorithms/clues.js';
import type { Polygon } from './polygonBoards.js';

export function subdividedSquares(size: number) {
  const mid = Math.floor(size / 2), last = size - 1;
  const faces: Polygon[] = [];
  const round = (v: number) => Math.round(v * 1000) / 1000;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const quartered = (x === 0 && y === 0) || (x === last && y === last) ||
      (size >= 5 && ((x === mid + 1 && y === 1) || (x === mid - 1 && y === last - 1)));
    const n = x === mid && y === mid ? 3 : quartered ? 2 : 1;
    const span = 2 / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const left = round(x * 2 + i * span), right = round(x * 2 + (i + 1) * span);
      const top = round(y * 2 + j * span), bottom = round(y * 2 + (j + 1) * span);
      faces.push({ span, center: [x * 2 + (i + .5) * span, y * 2 + (j + .5) * span],
        points: [[left, top], [right, top], [right, bottom], [left, bottom]] });
    }
  }
  return { size, h: size * 2, w: size * 2, faces };
}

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
