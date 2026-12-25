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

// Levels are laid out two to a row. Contacts between levels do not
// project to shared edges, so link the matching cubes while building.
export function stackedCubes(size: number) {
  const columnStep = Math.ceil(4 * size / 3) + 1;
  const rowStep = size + 1;
  const faces: Polygon[] = [];
  const contacts: [number, number][] = [];
  let below: number[][] = [];
  for (let z = 0; z < size; z++) {
    const x0 = z % 2 * columnStep, y0 = Math.floor(z / 2) * rowStep;
    const point = (x: number, y: number): Vertex =>
      [Math.round(1000 * (x0 + x + (size - y) / 3)) / 1000, y0 + y];
    const level: number[][] = [];
    for (let y = 0; y < size; y++) {
      const row: number[] = [];
      for (let x = 0; x < size; x++) {
        const face = convexFace([point(x, y), point(x + 1, y), point(x + 1, y + 1), point(x, y + 1)]);
        if (z) contacts.push([below[y][x], faces.length]);
        row.push(faces.length);
        faces.push({ ...face, cube: { x, y, z } });
      }
      level.push(row);
    }
    below = level;
  }
  return { size, h: rowStep * Math.ceil(size / 2) - 1, w: 2 * columnStep - 1, faces, contacts };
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

// A square at the back and four strips of trapezoids per depth.
// Work in sixths until projection, then match the collection's precision.
export function perspective(size: number) {
  const faces: Polygon[] = [];
  const levels = [6];
  for (let i = 0; i < size; i++) levels.push(levels[i] + i + 2);
  const offset = levels[size] * size;
  const round = (n: number) => Math.round((n + offset) * 1000 / 6) / 1000;
  const point = (x: number, y: number): Vertex => [round(x), round(y)];
  const back = (x: number, y: number) => point((2 * x - size) * 6, (2 * y - size) * 6);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++)
    faces.push(convexFace([back(x, y), back(x + 1, y), back(x + 1, y + 1), back(x, y + 1)]));
  for (let depth = 0; depth < size; depth++) for (let side = 0; side < 4; side++) {
    const rim = (k: number, level: number) => {
      const scale = levels[level], a = (2 * k - size) * scale, b = size * scale;
      return side === 0 ? point(a, -b) : side === 1 ? point(b, a) : side === 2 ? point(-a, b) : point(-b, -a);
    };
    for (let k = 0; k < size; k++) faces.push(convexFace([rim(k, depth + 1), rim(k + 1, depth + 1),
      rim(k + 1, depth), rim(k, depth)]));
  }
  const extent = Math.ceil(offset / 3);
  return { size, h: extent, w: extent, faces };
}
