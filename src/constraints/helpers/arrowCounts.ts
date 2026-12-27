import type { PuzzleElements } from '../../types';
import { cellLabels, type Lattice } from './lattice';
import { rays } from './rays.js';

export { rays } from './rays.js';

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
