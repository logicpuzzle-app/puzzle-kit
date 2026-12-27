import type { PuzzleElements } from '../../types';
import { getLitsBorders, litsBorderKey, type LitsContext } from './litsBorders';
import { rectangularBoard, type RectangularBoard } from './rectangularBoard';

/** Rows are logical, zero-based indexes inside this one view. Board references
 * are always exact keys taken from the selected Grid or Topology. */
export function lattice(ctx: LitsContext) {
  const board = rectangularBoard({ ...ctx, referenceMode: ctx.referenceMode ?? (ctx.topology ? 'topology' : 'grid') });
  if (!board) return null;
  const top = ctx.referenceMode === 'grid' || !ctx.topology ? 0 : (ctx.grid.marginTop ?? 0);
  const left = ctx.referenceMode === 'grid' || !ctx.topology ? 0 : (ctx.grid.marginLeft ?? 0);
  const { rows: h, cols: w } = ctx.grid;
  const cell = (r: number, c: number) => board.at(top + r, left + c);
  const rows = Array.from({ length: h }, () => [] as string[]);
  const columns = Array.from({ length: w }, () => [] as string[]);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const id = cell(r, c)?.id;
    if (id === undefined) continue;
    rows[r].push(id);
    columns[c].push(id);
  }
  return { ...board, top, left, h, w, cell, rows, columns };
}
export type Lattice = NonNullable<ReturnType<typeof lattice>>;
const colors = new Set(['#000000', '#444444', '#808080', '#374151', '#000', 'black']);
export function isBlackSurface(s: Pick<PuzzleElements['surfaces'][string], 'color' | 'displayMode'>) {
  return s.displayMode !== 'dot' && colors.has(s.color.toLowerCase());
}

export function blackCells(b: RectangularBoard, layer: PuzzleElements) {
  const cells = new Set<string>();
  for (const s of Object.values(layer.surfaces)) {
    if (!isBlackSurface(s) || b.excluded.has(s.cellId)) continue;
    if (!b.cells.has(s.cellId)) return null;
    cells.add(s.cellId);
  }
  return cells;
}

/** Numbered line puzzles use one plain annotation at the centre of each
 * labelled cell. Keep annotation keys separate from cell lookup. */
export function plainCellNumbers(elements: PuzzleElements, layer: 'problem' | 'answer') {
  return Object.entries(elements.numbers).every(([id, n]) => n.id === id && n.layer === layer &&
    n.position === 'center' && n.direction === undefined && n.angle === undefined && !n.candidates &&
    typeof n.value === 'string');
}

export function cellLabels(b: RectangularBoard, layer: PuzzleElements) {
  const labels = new Map<string, string>();
  for (const number of Object.values(layer.numbers)) {
    const id = number.cellId;
    if (number.position !== 'center' || b.excluded.has(id)) continue;
    if (!b.cells.has(id) || labels.has(id)) return null;
    labels.set(id, number.value);
  }
  return labels;
}

export function digits(b: RectangularBoard, layer: PuzzleElements) {
  const labels = cellLabels(b, layer);
  if (!labels) return null;
  const result = new Map<string, number>();
  for (const [id, label] of labels) {
    if (!/^(0|[1-9]\d*)$/.test(label) || !Number.isSafeInteger(Number(label))) return null;
    result.set(id, Number(label));
  }
  return result;
}

export function borders(ctx: LitsContext, b: RectangularBoard, layer: PuzzleElements) {
  return getLitsBorders({ ...ctx, puzzle: { ...ctx.puzzle, problem: layer } }, b);
}
export const pair = litsBorderKey;
