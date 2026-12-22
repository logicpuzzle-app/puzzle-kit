import { dotPattern } from '../constraints/helpers/dotPatterns.js';

export function dotPanel(title: string) {
  const shape = dotPattern(title);
  if (!shape) throw Error('Unknown dot pattern');
  const { h, w, black } = shape;
  return { k: 'panel', c: [], v: 0, t: JSON.stringify({ title, h, w, black, clues: [] }) };
}

export function readDotPanel(item: unknown): string {
  if (!item || typeof item !== 'object' || Object.keys(item).length !== 4) throw Error('Invalid dot pattern');
  const { k, c, v, t } = item as Record<string, unknown>;
  if (k !== 'panel' || !Array.isArray(c) || c.length || v !== 0 || typeof t !== 'string')
    throw Error('Unexpected dot panel');
  const panel = JSON.parse(t);
  const shape = dotPattern(panel?.title);
  if (!shape || Object.keys(panel).length !== 5 || panel.h !== shape.h || panel.w !== shape.w ||
      !Array.isArray(panel.clues) || panel.clues.length || !Array.isArray(panel.black) ||
      panel.black.length !== shape.black.length) throw Error('Invalid panel fields');
  const remaining = new Set(shape.black.map(([y, x]) => shape.w * y + x));
  for (const cell of panel.black) {
    if (!Array.isArray(cell) || cell.length !== 2 ||
        !cell.every((n, i) => Number.isInteger(n) && n >= 0 && n < (i ? shape.w : shape.h)) ||
        !remaining.delete(shape.w * cell[0] + cell[1])) throw Error('Pattern and letter disagree');
  }
  return panel.title;
}
