import type { PuzzleElements } from '../../types';
import { cellLabels, type Lattice } from './lattice';

export const rays = [
  { name: '', dr: 0, dc: 0 }, { name: 'up', dr: -1, dc: 0 }, { name: 'down', dr: 1, dc: 0 },
  { name: 'left', dr: 0, dc: -1 }, { name: 'right', dr: 0, dc: 1 },
];
export function arrowCounts(b: Lattice, layer: PuzzleElements) {
  const labels = cellLabels(b, layer);
  if (!labels) return null;
  const arrows = new Map<string, { ray: typeof rays[number]; value: number | '?' }>();
  for (const entry of Object.values(layer.numbers)) {
    if (entry.position !== 'center' || b.excluded.has(entry.cellId)) continue;
    const ray = rays[entry.direction ?? 0];
    if (!ray || entry.angle != null || !/^(?:0|[1-9]\d*|\?)$/.test(entry.value)) return null;
    arrows.set(entry.cellId, { ray, value: entry.value === '?' ? '?' : Number(entry.value) });
  }
  return arrows;
}
