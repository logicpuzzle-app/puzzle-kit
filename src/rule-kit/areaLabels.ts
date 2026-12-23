import { areaRuns, printedAreas } from '../constraints/helpers/subdividedSquares.js';
import type { Polygon } from '../constraints/helpers/polygonBoards.js';

type Face = Pick<Polygon, 'span'>;
type Item = { k: string; c: number[]; v: number; t: string };

export function areaItems(faces: readonly Face[], hints: ReadonlyMap<number, string>) {
  const { text, legend } = printedAreas(faces, i => hints.get(i));
  const items = Array.from(text, ([i, t]) => ({ k: 'ctext', c: [i], v: 0, t }));
  if (legend.length) items.push({ k: 'label', c: [], v: 0, t: legend.join('\n') });
  return items;
}

export function areaHints(faces: readonly Face[], items: unknown) {
  if (!Array.isArray(items) || items.length > faces.length + 1 || !items.every(item =>
    item && typeof item.t === 'string' && item.v === 0 && Array.isArray(item.c) &&
    Object.keys(item).length === 4 && (item.k === 'ctext' || item.k === 'label')))
    throw Error('Invalid area labels');
  const annotations: Item[] = items;
  const labels = new Map<string, string>();
  const last = annotations.at(-1);
  if (last?.k === 'label') {
    for (const line of last.t.split('\n')) {
      const [key, value] = line.split(' = ');
      labels.set(key, value);
    }
  }
  const hints = new Map<number, string>();
  for (const item of annotations) {
    if (item.k !== 'ctext') continue;
    const [i] = item.c;
    const text = labels.get(item.t) ?? item.t;
    const runs = areaRuns(text);
    if (!Number.isInteger(i) || !faces[i] || hints.has(i) || !runs || !runs.some(n => !Number.isInteger(n)))
      throw Error('Invalid area hint');
    hints.set(i, runs.join(','));
  }
  // Reconstruct the same lettering, order and line breaks. This also
  // rejects unused legend entries and missing or ambiguous captions.
  const expected = areaItems(faces, hints);
  if (annotations.length !== expected.length || expected.some(({ k, c, t }, i) =>
    annotations[i].k !== k || annotations[i].t !== t || annotations[i].c.length !== c.length ||
    c.some((site, j) => annotations[i].c[j] !== site))) throw Error('Invalid area legend');
  return hints;
}
