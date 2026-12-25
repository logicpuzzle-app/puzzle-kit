import type { Polygon, Vertex } from './polygonBoards.js';

// The collection publishes three fixed dissections. Entries here are
// row-major unit-square numbers before merging, never Kit cell references.
const groups: Record<number, number[][]> = {
  6: [[0, 1], [3, 4], [18, 24, 25], [27, 28]],
  8: [[0, 8], [3, 4], [14, 15], [25, 33], [28, 36], [30, 38, 39], [48, 56, 57], [52, 60], [54, 55, 63]],
  10: [[0, 1, 10], [4, 13, 14], [6, 16, 17], [30, 40, 41], [33, 34], [36, 46], [61, 71], [63, 73, 74], [66, 67, 77]],
};

export function outlinedCells(size: number) {
  const units = groups[size];
  if (!units) throw Error('Unknown dissection');
  const owners = new Map<number, number[]>();
  for (const group of units) for (const slot of group) {
    if (owners.has(slot) || slot < 0 || slot >= size * size) throw Error('Overlapping unit squares');
    owners.set(slot, group);
  }
  const faces: Polygon[] = [];
  for (let slot = 0; slot < size * size; slot++) {
    const group = owners.get(slot) ?? [slot];
    if (group[0] !== slot) continue;
    const squares = group.map(i => [i % size, Math.floor(i / size)] as const);
    const edges: [Vertex, Vertex][] = [];
    for (const [x, y] of squares) {
      const corners: Vertex[] = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]];
      for (const [i, start] of corners.entries()) {
        const end = corners[(i + 1) % 4];
        const reverse = edges.findIndex(([a, b]) => a[0] === end[0] && a[1] === end[1] &&
          b[0] === start[0] && b[1] === start[1]);
        if (reverse < 0) edges.push([start, end]);
        else edges.splice(reverse, 1);
      }
    }
    // The provider follows unit edges clockwise from the first corner,
    // retaining straight-through vertices where other cells can meet.
    const points: Vertex[] = [];
    let next: Vertex = squares[0];
    while (edges.length) {
      const i = edges.findIndex(([a]) => a[0] === next[0] && a[1] === next[1]);
      if (i < 0) throw Error('Open cell boundary');
      points.push(next);
      next = edges.splice(i, 1)[0][1];
    }
    // The bounding-box center of an L sits exactly on its concave vertex.
    // Put the text and white dot inside the unit square at the bend.
    const elbow = squares.find(([x, y]) => squares.filter(([u, v]) => Math.abs(x - u) + Math.abs(y - v) === 1).length === 2);
    const center: Vertex = elbow ? [elbow[0] + .5, elbow[1] + .5] :
      [squares.reduce((n, [x]) => n + x, 0) / squares.length + .5,
        squares.reduce((n, [, y]) => n + y, 0) / squares.length + .5];
    faces.push({ points, center, span: 1 });
  }
  return { size, h: size, w: size, faces };
}
