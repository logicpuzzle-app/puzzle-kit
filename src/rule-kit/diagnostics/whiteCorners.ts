import type { Evidence, Input } from './profiles';

// A grid vertex has eight 45° sectors. A white region meeting the vertex
// can have a right angle, a straight side, or cover the entire vertex.
// Separate white regions can meet diagonally, so check each arc separately.
const rectangleCorners = Array.from({ length: 256 }, (_, mask) => mask).filter(mask => {
  const arc = mask.toString(2).padStart(8, '0');
  const start = arc.indexOf('0');
  if (start < 0) return true;
  return (arc.slice(start) + arc.slice(0, start)).split(/0+/).every(run =>
    !run || run.length === 2 || run.length === 4);
});

export function whiteCorner({ puzzle: { h, w, cells }, values }: Input): Evidence | undefined {
  // Clockwise from the cell for which the vertex is the upper-left corner.
  const offsets = [[0, 0], [0, -1], [-1, -1], [-1, 0]];
  for (let row = 0; row <= h; row++) for (let col = 0; col <= w; col++) {
    let known = 0, white = 0;
    const fixed: number[] = [];
    for (const [corner, [dy, dx]] of offsets.entries()) {
      const r = row + dy, c = col + dx;
      const inside = r >= 0 && r < h && c >= 0 && c < w;
      const i = r * w + c;
      const blank = inside && cells[i] === null;
      const tile = blank ? values[i] : 0;
      if (tile === null) continue;
      known |= 3 << (2 * corner);
      if (!blank) continue;
      fixed.push(i);
      // The triangle code identifies its black corner clockwise from NW.
      // At the two adjacent corners only one of the two sectors is white.
      const sectors = tile ? [0, 2, 3, 1][(tile + 3 - corner) % 4] : 3;
      white |= sectors << (2 * corner);
    }
    if (white && !rectangleCorners.some(mask => (mask & known) === white))
      return { reason: 'white-corner', cells: fixed, vertices: [row * (w + 1) + col] };
  }
}
