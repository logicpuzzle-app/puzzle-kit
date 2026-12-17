import { boundaryLabels, emptyBoundaryRuns, validBoundaryRuns, type BoundaryRuns } from '../constraints/helpers/boundaryRuns.js';
import { slotPairs } from './rooms.js';

// Positions in the collection file are cell pairs and vertex coordinates.
// Keep these separate, even when both tuples contain the same two numbers.
export function sampleBoundaryRuns(h: number, w: number, items: readonly unknown[]) {
  const result = emptyBoundaryRuns(h, w);
  const pairs = new Map(slotPairs(h, w).map((pair, i) => [pair.join(','), i]));
  for (const item of items) {
    if (!item || typeof item !== 'object' || Object.keys(item).length !== 4 ||
        !('k' in item) || !('c' in item) || !('v' in item) || !('t' in item) ||
        (item.k !== 'edge' && item.k !== 'node') || item.v !== (item.k === 'edge' ? 2 : 0) ||
        !Array.isArray(item.c) || item.c.length !== 2 || typeof item.t !== 'string' ||
        item.t.length > 7) throw Error('Invalid boundary hint');
    const [a, b] = item.c;
    const label = item.t.split(',').sort().join(',');
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || !boundaryLabels.includes(label))
      throw Error('Invalid boundary numbers or coordinates');
    const edge = item.k === 'edge';
    const slot = edge ? pairs.get([Math.min(a, b), Math.max(a, b)].join(',')) :
      a > 0 && a < h && b > 0 && b < w ? (a - 1) * (w - 1) + b - 1 : undefined;
    const marks = edge ? result.edge : result.vertex;
    if (slot === undefined || marks[slot] !== null) throw Error('Missing or duplicate boundary position');
    marks[slot] = label;
  }
  return result;
}

export function boundaryRunItems(h: number, w: number, marks: BoundaryRuns) {
  if (!validBoundaryRuns(h, w, marks)) throw Error('Invalid boundary hints');
  const pairs = slotPairs(h, w);
  return [
    ...marks.edge.flatMap((t, i) => t === null ? [] : [{ k: 'edge', c: pairs[i], v: 2, t }]),
    ...marks.vertex.flatMap((t, i) => t === null ? [] : [{
      k: 'node', c: [1 + Math.floor(i / (w - 1)), 1 + i % (w - 1)], v: 0, t,
    }]),
  ];
}
