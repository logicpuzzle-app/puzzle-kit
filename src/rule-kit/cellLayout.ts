import { shadeOrder } from './shadeOrder.js';

export const shapeSides = Object.freeze([4, 5]);

function checkDimensions(h: number, w: number) {
  if (h !== w || !shapeSides.includes(h)) throw Error('Unsupported choice grid');
}

// A coordinate list, unlike a grid of numbered clues, describes which
// cells exist. No particular order is required when importing the list.
export function shapeSample(input: unknown) {
  const fields = ['topo', 'size', 'h', 'w', 'clues', 'items', 'params', 'm', 'lv', 'pos'];
  if (!input || typeof input !== 'object' || Object.keys(input).some(key => !fields.includes(key)))
    throw Error('Invalid choice grid');
  const { topo, size, h, w, pos, m, clues, items, params } = input as Record<string, unknown>;
  if (topo !== 'cells' || typeof h !== 'number' || typeof w !== 'number' || size !== h ||
      m !== 'shade' || !Array.isArray(pos) || !pos.length || pos.length > h * w ||
      ![clues, items, params].every(v => Array.isArray(v) && !v.length))
    throw Error('Only the shape may be supplied');
  checkDimensions(h, w);
  const cells = Array<null | 'unused'>(h * w).fill('unused');
  for (const pair of pos) {
    if (!Array.isArray(pair) || pair.length !== 2) throw Error('Missing square coordinates');
    const [r, c] = pair;
    if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= h || c < 0 || c >= w ||
        cells[r * w + c] !== 'unused') throw Error('Invalid or repeated coordinate');
    cells[r * w + c] = null;
  }
  return { h, w, cells };
}

export function shapeLayout({ h, w, cells }: { h: number; w: number; cells: readonly unknown[] }) {
  checkDimensions(h, w);
  if (cells.length !== h * w) throw Error('Incomplete shape');
  const local: number[] = [], pos: [number, number][] = [];
  for (const [i, cell] of cells.entries()) {
    if (cell === 'unused') continue;
    if (cell !== null) throw Error('This placement takes no printed clues');
    pos.push([Math.floor(i / w), i % w]);
    local.push(i);
  }
  const puzzle = { topo: 'cells', size: h, h, w, pos, clues: [], items: [], params: [], m: 'shade' };
  return { ...shadeOrder(h * w, local), puzzle };
}
