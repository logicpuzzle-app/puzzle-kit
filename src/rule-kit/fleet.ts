import { isShipLength } from '../constraints/helpers/illustratedLists.js';
import { panelSlot, singlePanel } from './diagram.js';

/** Each row is one ship, with its bow on the left. Diagram coordinates
 * are local to the provider's illustration, never board references. */
export function readFleet(items: unknown[], area: number) {
  const p = singlePanel(items, ['title', 'h', 'w', 'black', 'clues']);
  const { h, w, black, clues } = p;
  if (p.title !== '艦隊' || typeof h !== 'number' || typeof w !== 'number' ||
      !Number.isInteger(h) || h < 1 || h > area || !Number.isInteger(w) || w < 1 || w > 4 ||
      !Array.isArray(black) || black.length > area || !Array.isArray(clues) || clues.length)
    throw Error('Invalid fleet panel');
  const rows = Array<number>(h).fill(0);
  const seen = new Set<number>();
  for (const cell of black) {
    if (!Array.isArray(cell) || cell.length !== 2) throw Error('Invalid ship cell');
    const [r, c] = cell;
    const slot = panelSlot(h, w, r, c);
    if (slot === undefined || seen.has(slot)) throw Error('Invalid or repeated ship cell');
    seen.add(slot);
    rows[r]++;
  }
  if (Math.max(...rows) !== w || rows.some((length, r) =>
    !length || Array.from({ length }, (_, c) => r * w + c).some(slot => !seen.has(slot))))
    throw Error('Empty or disconnected ship');
  return rows.map(String);
}

export function fleetItem(list: readonly string[]) {
  if (!list.length || !list.every(isShipLength)) throw Error('Invalid ship lengths');
  const black = list.flatMap((len, r) => Array.from({ length: Number(len) }, (_, c) => [r, c]));
  const panel = { title: '艦隊', h: list.length, w: Math.max(...list.map(Number)), black, clues: [] };
  return { k: 'panel', c: [], v: 0, t: JSON.stringify(panel) };
}
