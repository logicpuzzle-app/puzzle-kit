/** Run lengths on the eight neighbours. Distinct runs need a gap between
 * them, including across the seam. Zero and a full circle are singletons. */
export const boundaryLabels = Object.freeze([
  '0', '1', '2', '3', '4', '5', '6', '7', '8',
  '1,1', '1,2', '1,3', '1,4', '1,5', '2,2', '2,3', '2,4', '3,3',
  '1,1,1', '1,1,2', '1,1,3', '1,2,2', '1,1,1,1',
]);

export type BoundaryPoint = 'edge' | 'vertex';
export type BoundaryRuns = Record<BoundaryPoint, (string | null)[]>;
export const boundaryRunSlot = 'boundary-runs';
export const boundaryRunSymbol = (label: string) => 'boundary-run-' + label;
const symbols = new Map(boundaryLabels.map(label => [boundaryRunSymbol(label), label]));
export const readBoundaryRun = (type: string) => symbols.get(type);

export function emptyBoundaryRuns(h: number, w: number): BoundaryRuns {
  return {
    edge: Array(h * (w - 1) + (h - 1) * w).fill(null),
    vertex: Array((h - 1) * (w - 1)).fill(null),
  };
}

export function validBoundaryRuns(h: number, w: number, value: unknown): value is BoundaryRuns {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 2 ||
      !Object.hasOwn(value, 'edge') || !Object.hasOwn(value, 'vertex')) return false;
  const expected = emptyBoundaryRuns(h, w);
  return (['edge', 'vertex'] as const).every(point => {
    const labels = (value as BoundaryRuns)[point];
    return Array.isArray(labels) && labels.length === expected[point].length &&
      Array.from(labels).every(label => label === null || boundaryLabels.includes(label));
  });
}
