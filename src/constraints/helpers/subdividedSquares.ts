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

// A run is rounded once, after adding whole, quarter and ninth squares.
// Keep exact weights so e.g. nine ninths count as one, never 0.99.
const weights = new Map<number, number>();
const maxWeight = 8 * 36;
for (let ninths = 0; ninths < 9; ninths++) {
  for (let n = 4 * ninths; n <= maxWeight; n += 9)
    weights.set(Math.floor((n * 100 + 18) / 36) / 100, n);
}

export function areaRuns(raw: string) {
  if (/[^0-9０-９.．,，、·\s]/u.test(raw)) return null;
  const parts = raw.normalize('NFKC').trim().split(/\s*[,、·]\s*|\s+/u);
  if (parts.length > 8 || !parts.every(p => /^[0-8](?:\.\d{1,2})?$/.test(p))) return null;
  const values = parts.map(Number);
  let sum = 0;
  for (const value of values) {
    const weight = weights.get(value);
    if (weight === undefined || (weight === 0 && values.length !== 1)) return null;
    sum += weight;
  }
  return sum <= maxWeight ? values : null;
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
