import type { Polygon, Vertex } from './polygonBoards.js';

// Fit an axis-aligned label inside all supporting lines of a convex face.
// A screen-space bounding box can extend well outside a slanted cell.
export function convexFace(points: Vertex[]): Polygon {
  const x = points.reduce((s, p) => s + p[0], 0) / points.length;
  const y = points.reduce((s, p) => s + p[1], 0) / points.length;
  let span = Infinity;
  for (const [i, [a, b]] of points.entries()) {
    const [u, v] = points[(i + 1) % points.length];
    const dx = u - a, dy = v - b;
    span = Math.min(span, 2 * Math.abs(dx * (y - b) - dy * (x - a)) / (Math.abs(dx) + Math.abs(dy)));
  }
  if (!(span > 0 && Number.isFinite(span))) throw Error('Empty face');
  return { points, center: [x, y], span: span * 1.12 };
}

export function cubeFaces(size: number) {
  const faces: Polygon[] = [];
  const panels: [Vertex, Vertex, Vertex][] = [
    [[size, 0], [1, .5], [-1, .5]],
    [[0, size / 2], [1, .5], [0, 1]],
    [[size, size], [1, -.5], [0, 1]],
  ];
  for (const [[ox, oy], [ux, uy], [vx, vy]] of panels) {
    const point = (col: number, row: number): Vertex =>
      [ox + col * ux + row * vx, oy + col * uy + row * vy];
    for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
      faces.push(convexFace([point(col, row), point(col + 1, row), point(col + 1, row + 1), point(col, row + 1)]));
    }
  }
  return { size, h: size * 2, w: size * 2, faces };
}

export function rectangle(x: number, y: number, width: number, height: number): Polygon {
  return { points: [[x, y], [x + width, y], [x + width, y + height], [x, y + height]],
    center: [x + width / 2, y + height / 2], span: Math.min(width, height) };
}

export function mergedSquares(size: number) {
  const large = [[size - 3, 1]];
  if (size >= 6) large.push([1, size - 3]);
  const faces = large.map(([x, y]) => rectangle(x, y, 2, 2));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (!large.some(([u, v]) => u <= x && x < u + 2 && v <= y && y < v + 2))
      faces.push(rectangle(x, y, 1, 1));
  }
  return { size, h: size, w: size, faces };
}
