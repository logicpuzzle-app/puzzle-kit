import type { PuzzleElements } from '../../types';
import type { CheckResult, ValidationContext } from '../validators/core';
import { getLitsBorders, litsBorderKey, type LitsContext } from './litsBorders';
import { rectangularBoard, type RectangularBoard } from './rectangularBoard';

export const ok: CheckResult = { ok: true };
export const unavailable: CheckResult = { ok: false, unavailable: true };
export const fail = (...elements: string[]): CheckResult => ({ ok: false, elements });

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
export function isBlackSurface(s: PuzzleElements['surfaces'][string]) {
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

export function components(b: RectangularBoard, keys: Iterable<string>,
  connected: (a: string, b: string) => boolean = () => true) {
  const remaining = new Set(keys);
  const groups: string[][] = [];
  for (const key of remaining) {
    remaining.delete(key);
    const group = [key];
    for (const id of group) for (const neighbor of b.cells.get(id)!.neighbors) {
      if (remaining.has(neighbor) && connected(id, neighbor)) {
        remaining.delete(neighbor);
        group.push(neighbor);
      }
    }
    groups.push(group);
  }
  return groups;
}

export function duplicates(groups: Iterable<string[]>, values: ReadonlyMap<string, number>): CheckResult {
  for (const group of groups) {
    const seen = new Map<number, string>();
    for (const key of group) {
      const value = values.get(key);
      if (value === undefined) continue;
      const same = seen.get(value);
      if (same !== undefined) return fail(same, key);
      seen.set(value, key);
    }
  }
  return ok;
}

export function borders(ctx: LitsContext, b: RectangularBoard, layer: PuzzleElements) {
  return getLitsBorders({ ...ctx, puzzle: { ...ctx.puzzle, problem: layer } }, b);
}
export const pair = litsBorderKey;

/** All conditions for a single validation share the same read-only inputs.
 * An unresolved reference never becomes an empty, hence valid, board. */
export function checks<T extends object>(get: (ctx: ValidationContext) => T | null) {
  const cache = new WeakMap<ValidationContext, T | null>();
  return (fn: (value: T) => CheckResult) => (ctx: ValidationContext): CheckResult => {
    if (!cache.has(ctx)) cache.set(ctx, get(ctx));
    const value = cache.get(ctx);
    return value ? fn(value) : unavailable;
  };
}

export function runs(values: boolean[], cycle = false): number[] {
  const start = cycle ? Math.max(0, values.indexOf(false)) : 0;
  const result: number[] = [];
  let length = 0;
  for (let i = 0; i < values.length; i++) {
    if (values[(start + i) % values.length]) length++;
    else if (length) { result.push(length); length = 0; }
  }
  if (length) result.push(length);
  return result;
}

export function noShadedSquare(b: Lattice, black: Set<string>) {
  for (const id of black) {
    const { row: r, col: c } = b.cells.get(id)!;
    const rest = [b.at(r, c+1), b.at(r+1, c), b.at(r+1, c+1)];
    if (rest.every(cell => cell && black.has(cell.id))) return fail(id, ...rest.map(cell => cell!.id));
  }
  return ok;
}

export function separateShading(b: Lattice, black: Set<string>) {
  for (const id of black) {
    const adjacent = b.cells.get(id)!.neighbors.find(key => black.has(key));
    if (adjacent !== undefined) return fail(id, adjacent);
  }
  return ok;
}
