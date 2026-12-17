import { isPentomino, referenceShape } from '../constraints/helpers/pentominoes.js';
import { panelSlot, singlePanel } from './diagram.js';

/** A title identifies a shape in the palette. Check the cells as well.
 * This prevents a mismatched diagram being silently replaced on save. */
export function pieceName(item: unknown) {
  const p = singlePanel([item], ['title', 'h', 'w', 'black', 'clues']);
  if (!isPentomino(p.title) || !Array.isArray(p.black) || !Array.isArray(p.clues) || p.clues.length)
    throw Error('Invalid piece diagram');
  const { h, w, black } = referenceShape(p.title);
  if (p.h !== h || p.w !== w || p.black.length !== black.length) throw Error('Unexpected piece dimensions');
  const expected = new Set(black.map(([r, c]) => r * w + c));
  for (const cell of p.black) {
    if (!Array.isArray(cell) || cell.length !== 2) throw Error('Invalid piece cell');
    const slot = panelSlot(h, w, cell[0], cell[1]);
    if (slot === undefined || !expected.delete(slot)) throw Error('Unexpected piece cell');
  }
  return p.title;
}

export function pieceItem(name: string) {
  if (!isPentomino(name)) throw Error('Unknown piece');
  return { k: 'panel', c: [], v: 0, t: JSON.stringify(referenceShape(name)) };
}
