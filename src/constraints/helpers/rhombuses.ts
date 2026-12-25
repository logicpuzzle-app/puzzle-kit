import type { Polygon, Vertex } from './polygonBoards.js';
import { convexFace } from './projectedFaces.js';

export function rhombuses(size: number) {
  const cols = Math.floor(size / 2) + 1, rows = 2 * size;
  const altitude = Math.sqrt(3) / 2;
  const faces: Polygon[] = [];
  const add = (corners: Vertex[]) => {
    const points = corners.map(([x, y]): Vertex => [x / 2, Math.round((y + 1) * altitude * 1000) / 1000]);
    faces.push(convexFace(points));
  };
  // Each level starts with the vertical diamonds followed by the pairs
  // that slope in opposite directions. The slopes flip on alternate rows.
  for (let y = 0; y <= rows; y++) {
    const odd = y % 2;
    for (let col = odd; col < cols; col++) {
      const x = col * 6 + (odd ? 0 : 3);
      add([[x, y - 1], [x + 1, y], [x, y + 1], [x - 1, y]]);
    }
    if (y === rows) break;
    for (let col = 0; col < cols; col++) {
      const x = col * 6;
      const left: Vertex[] = [[x + odd, y], [x + 2 + odd, y], [x + 3 - odd, y + 1], [x + 1 - odd, y + 1]];
      add(left);
      add(left.map(([u, v]) => [2 * x + 6 - u, v]));
    }
  }
  return { size, h: rows + 2, w: cols * 3, faces };
}
