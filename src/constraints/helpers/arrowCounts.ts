import type { PuzzleElements } from '../../types';
import { cellLabels, type Lattice } from './lattice';

export const rays = [
  { name: '', dr: 0, dc: 0 }, { name: 'up', dr: -1, dc: 0 }, { name: 'down', dr: 1, dc: 0 },
  { name: 'left', dr: 0, dc: -1 }, { name: 'right', dr: 0, dc: 1 },
];
type Arrow = { ray: typeof rays[number]; value: number | '?' };

export function arrowCounts(b: Lattice, layer: PuzzleElements) {
  const labels = cellLabels(b, layer);
  if (!labels) return null;
  const arrows = new Map<string, Arrow>();
  for (const entry of Object.values(layer.numbers)) {
    if (entry.position !== 'center' || b.excluded.has(entry.cellId)) continue;
    const ray = rays[entry.direction ?? 0];
    if (!ray || !Number.isInteger(entry.direction ?? 0) || entry.angle != null || !/^(?:0|[1-9]\d*|\?)$/.test(entry.value)) return null;
    if (entry.value !== '?' && !Number.isSafeInteger(Number(entry.value))) return null;
    arrows.set(entry.cellId, { ray, value: entry.value === '?' ? '?' : Number(entry.value) });
  }
  return arrows;
}

// Unknown or undirected clues impose no count and cannot be marked satisfied.
export function arrowSatisfied(b: Lattice, id: string, { ray, value }: Arrow, shaded: ReadonlySet<string>) {
  const cell = b.cells.get(id);
  if (!cell || !ray.name || value === '?') return undefined;
  let count = 0;
  for (let r = cell.row + ray.dr, c = cell.col + ray.dc;
    r >= b.top && r < b.top + b.h && c >= b.left && c < b.left + b.w; r += ray.dr, c += ray.dc) {
    const next = b.at(r, c);
    if (next && shaded.has(next.id)) count++;
  }
  return count === value;
}
