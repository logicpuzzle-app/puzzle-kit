// Bits start at the top, move clockwise around the six outside strokes,
// then use bit 6 for the middle. Each occurrence may be restored on its own.
export const segmentDigits = Object.freeze([0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f]);

// All 128 shapes can be drawn, but the wire key uses one-based signed bytes.
export const maxSegmentPatterns = 127;

export function fitsSegmentKey(groups: Iterable<string>) {
  const used = new Set<string>();
  for (const group of groups) {
    for (const mask of group.split(',')) used.add(mask);
    if (used.size > maxSegmentPatterns) return false;
  }
  return true;
}

export function isSegmentMask(text: string) {
  return /^(?:0|[1-9][0-9]{0,2})$/u.test(text) && Number(text) <= 127;
}

export function readSegmentGroup(raw: string) {
  const masks = raw.split(',');
  return masks.length <= 4 && masks.every(isSegmentMask) ? masks.map(Number) : null;
}
