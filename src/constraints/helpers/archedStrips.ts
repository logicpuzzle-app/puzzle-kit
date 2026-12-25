import type { Polygon, Vertex } from './polygonBoards.js';

export interface Bridge {
  /** Indexes in this diagram's ordered faces. */
  ends: readonly [number, number];
  path: readonly [Vertex, Vertex, Vertex];
}

// Four separate grids. The eight bridges count for connectivity, but
// not for reading a clue or testing a square inside one of the grids.
export function archedStrips(size: number) {
  const extent = 3 * size + 2;
  const faces: Polygon[] = [], bridges: Bridge[] = [];
  const middle = Math.floor(size / 2);
  for (let turn = 0; turn < 4; turn++) {
    const point = (x: number, y: number): Vertex => {
      for (let i = 0; i < turn; i++) [x, y] = [-y, x];
      return [x + extent, y + extent];
    };
    for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
      const x = 2 * col - size, y = 2 * row - extent;
      faces.push({ points: [point(x, y), point(x + 2, y), point(x + 2, y + 2), point(x, y + 2)],
        center: point(x + 1, y + 1), span: 2 });
    }
    const last = size - 1;
    const pairs = turn % 2 ? [[middle, last], [last, 0]] : [[0, last], [last, middle]];
    for (const [row, col] of pairs) {
      const y = 2 * row + 1 - extent, x = size + 3 + 2 * col;
      const from = turn * size ** 2 + row * size + last;
      const to = (turn + 1) % 4 * size ** 2 + (last - col) * size;
      bridges.push({ ends: [from, to], path: [point(size, y), point(x, y), point(x, -size)] });
    }
  }
  return { size, h: extent * 2, w: extent * 2, faces, bridges };
}
