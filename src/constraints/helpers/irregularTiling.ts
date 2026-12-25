import type { Polygon, Vertex } from './polygonBoards.js';

// Distances in hundredths of a displayed edge of length 2. Both faces
// sharing a tab must use the same seven points in opposite directions.
const profile = [[44, 0], [62, 10], [78, 36], [106, 44], [128, 32], [140, 10], [156, 0]];

function border(a: Vertex, b: Vertex, size: number): Vertex[] {
  const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]);
  const vertical = a[0] === b[0];
  const line = vertical ? x : y;
  const sign = line === 0 || line === size ? 0 : (x + 3 * y + Number(vertical)) % 4 < 2 ? 1 : -1;
  const points = profile.map(([distance, depth]): Vertex => {
    const u = vertical ? sign * depth : distance;
    const v = vertical ? distance : sign * depth;
    return [(200 * x + u) / 100, (200 * y + v) / 100];
  });
  if (a[0] !== x || a[1] !== y) points.reverse();
  return [[2 * a[0], 2 * a[1]], ...points];
}

function tile(x: number, y: number, width: number, height: number, size: number): Polygon {
  const corners: Vertex[] = [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
  const points: Vertex[] = [];
  for (const [i, start] of corners.entries()) {
    const [u, v] = corners[(i + 1) % corners.length];
    let current = start;
    const dx = Math.sign(u - start[0]), dy = Math.sign(v - start[1]);
    while (current[0] !== u || current[1] !== v) {
      const next: Vertex = [current[0] + dx, current[1] + dy];
      points.push(...border(current, next, size));
      current = next;
    }
  }
  return { points, center: [2 * x + width, 2 * y + height], span: 1.4 };
}

export function irregularTiling(size: number) {
  const faces: Polygon[] = [], markers: Vertex[] = [];
  const taken = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (x && y) markers.push([2 * x, 2 * y]);
    if (taken[y][x]) continue;
    const shape = (3 * x + 7 * y) % 9;
    const wide = shape <= 1 && x + 1 < size && !taken[y][x + 1];
    const tall = (shape === 4 || shape === 5) && y + 1 < size && !taken[y + 1][x];
    if (wide) taken[y][x + 1] = true;
    if (tall) taken[y + 1][x] = true;
    faces.push(tile(x, y, wide ? 2 : 1, tall ? 2 : 1, size));
  }
  return { size, h: size * 2, w: size * 2, faces, markers };
}
