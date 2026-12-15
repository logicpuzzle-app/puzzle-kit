/** Compatibility helpers for callers using a pair token in one known
 * point namespace. Store records have independent IDs and ordered endpoints. */
export function normalizeSegmentEndpoints(from: string, to: string): [string, string] {
  return from <= to ? [from, to] : [to, from];
}

/** Pair tokens are not board references or drawing instructions. */
export function generateLineId(from: string, to: string): string {
  return 'line:v2:' + JSON.stringify(normalizeSegmentEndpoints(from, to));
}

/** @deprecated Read endpoints from the line record. The old token format
 * can only be decoded when there is one possible separation. */
export function parseLineId(lineId: string): [string, string] | null {
  const prefix = 'line:v2:';
  if (!lineId.startsWith(prefix)) {
    const match = /^line-([^-]+)-([^-]+)$/.exec(lineId);
    return match ? [match[1], match[2]] : null;
  }
  try {
    const ids: unknown = JSON.parse(lineId.slice(prefix.length));
    return Array.isArray(ids) && ids.length === 2 && ids.every(id => typeof id === 'string')
      ? [ids[0], ids[1]] : null;
  } catch {
    return null;
  }
}

/**
 * Point type for grid points
 */
export type GridPointType = 'cell' | 'vertex' | 'edge-h' | 'edge-v';

/**
 * Find matching line in a collection by normalized endpoints.
 *
 * @param lines Collection of lines
 * @param from Start point ID
 * @param to End point ID
 * @returns The matching line or undefined
 */
export function findLineByEndpoints<T extends { from: string; to: string }>(
  lines: Record<string, T>,
  from: string,
  to: string
): T | undefined {
  const [normFrom, normTo] = normalizeSegmentEndpoints(from, to);

  return Object.values(lines).find(line => {
    const [lineFrom, lineTo] = normalizeSegmentEndpoints(line.from, line.to);
    return lineFrom === normFrom && lineTo === normTo;
  });
}
