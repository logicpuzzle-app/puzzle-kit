import { readRingInput } from '../constraints/helpers/runValues.js';

// At the collection boundary only, one-based rows and columns refer to
// zero-based row-major problem slots. They are never editor cell IDs.
export function directionLabels(h: number, w: number, items: unknown[]) {
  const labels = new Map<number, string>();
  for (const item of items) {
    const data = item as Record<string, unknown> | null;
    if (!data || Object.keys(data).length !== 4 || data.k !== 'label' || data.v !== 0 ||
        !Array.isArray(data.c) || data.c.length || typeof data.t !== 'string')
      throw Error('Unexpected direction label');
    const match = /^([1-9]\d*)行([1-9]\d*)列\u3000(.+)$/u.exec(data.t);
    if (!match || Number(match[1]) > h || Number(match[2]) > w)
      throw Error('Invalid direction label position');
    const slot = (Number(match[1]) - 1) * w + Number(match[2]) - 1;
    const text = match[3];
    if (labels.has(slot) || text.length < 2 || readRingInput(text, 'visible-wall')?.[0] !== text)
      throw Error('Invalid or duplicate direction label');
    labels.set(slot, text);
  }
  // Old exports kept a legend when its clue was removed. Read only the
  // positions still present in the numeric clue array, as the solver does.
  return (slot: number, numbers: number[]) => {
    const text = labels.get(slot);
    if (text === undefined && numbers.length === 1) return 'text:' + numbers[0];
    const printed = text?.split(' ').map(token => token[1]).sort().join();
    if (printed !== [...numbers].sort().join()) throw Error('Direction label and clue disagree');
    return 'text:' + text;
  };
}

export function directionClue(slot: number, width: number, text: string) {
  if (text.length === 1) return { numbers: [Number(text)] };
  const row = Math.floor(slot / width) + 1;
  const col = slot % width + 1;
  const item = { k: 'label', c: [], v: 0, t: row + '行' + col + '列　' + text };
  return { numbers: text.split(' ').map(token => Number(token[1])), item };
}

// The marked runs use one problem slot per label. Ordinary clues remain
// in the separate numeric array, including zero and repeated run lengths.
export function sideClues(cells: (string | null)[], items: unknown[]) {
  for (const item of items) {
    const data = item as Record<string, unknown> | null;
    if (!data || Object.keys(data).length !== 4 || data.k !== 'ctext' || data.v !== 0 ||
        !Array.isArray(data.c) || data.c.length !== 1 || typeof data.t !== 'string')
      throw Error('Unexpected run direction');
    const [slot] = data.c;
    if (!Number.isInteger(slot) || cells[slot] !== null || !/[↑→↓←]/u.test(data.t) ||
        readRingInput(data.t, 'directional-runs')?.[0] !== data.t)
      throw Error('Invalid or overlapping run direction');
    cells[slot] = 'text:' + data.t;
  }
  return (_slot: number, numbers: number[]) => 'text:' + numbers.join(' ');
}

export function sideClue(slot: number, text: string) {
  if (!/[↑→↓←]/u.test(text)) return { numbers: text.split(' ').map(Number) };
  return { item: { k: 'ctext', c: [slot], v: 0, t: text } };
}
