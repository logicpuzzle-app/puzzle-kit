import { expect, it } from 'vitest';
import { generateHexGridPoints, getHexVertices } from '../types/hexPoint';
import { PointType, PointUse } from '../types/point';

it.each([
  [1, 1, 1, 0], [1, 4, 12.5, 0], [5, 1, 8, 0], [2, 2, 25, 0],
  [4, 3, 10.75, 1], [3, 3, 40, 2], [2, 5, 6, 3],
])('shares clockwise corner references for %i by %i hexes at radius %f with border %i', (w, h, radius, border) => {
  const { points, centerList, nx0, ny0 } = generateHexGridPoints(w, h, radius, border);
  const cells = points.filter(p => p.type === PointType.CELL);
  const vertices = points.filter(p => p.type === PointType.VERTEX);
  const used = new Set<number>();
  const inside = new Set<number>();
  expect(centerList).toHaveLength(w * h);
  expect(cells).toHaveLength(nx0 * ny0);
  for (const cell of cells) {
    expect(cell.surround).toHaveLength(6);
    expect(new Set(cell.surround).size).toBe(6);
    const expected = getHexVertices(cell.x, cell.y, radius);
    cell.surround.forEach((slot, corner) => {
      const vertex = points[slot];
      expect(vertex.type).toBe(PointType.VERTEX);
      expect(vertex.degree).toBe(3);
      expect(vertex.x).toBeCloseTo(expected[corner].x, 9);
      expect(vertex.y).toBeCloseTo(expected[corner].y, 9);
      used.add(slot);
      if (cell.use === PointUse.INSIDE) inside.add(slot);
    });
    for (const slot of cell.adjacent) {
      const ring = points[slot].surround;
      const shared = cell.surround.filter(i => ring.includes(i));
      expect(shared).toHaveLength(2);
      const start = cell.surround.findIndex((i, j, r) => shared.includes(i) && shared.includes(r[(j + 1) % 6]));
      expect(start).toBeGreaterThanOrEqual(0);
      expect(ring[(ring.indexOf(cell.surround[start]) + 5) % 6]).toBe(cell.surround[(start + 1) % 6]);
    }
  }
  expect(used.size).toBe(vertices.length);
  expect(used.size).toBe(2 * (nx0 * ny0 + nx0 + ny0));
  expect(inside.size).toBe(2 * (w * h + w + h));
  for (const slot of used) expect(points[slot].use).toBe(inside.has(slot) ? PointUse.INSIDE : PointUse.OUTSIDE);
});

it('keeps the compatibility array dense and preserves its legacy edge slots and coordinates', () => {
  const { points, centerList } = generateHexGridPoints(3, 3, 40, 2);
  expect(centerList).toEqual([16, 17, 18, 23, 24, 25, 30, 31, 32]);
  const edges = points.slice(169, 316);
  expect(edges).toHaveLength(147);
  for (const edge of edges) expect(edge.type).toBe(PointType.EDGE_H);
  expect(edges[48]).toMatchObject({ x: expect.closeTo(203.2050807569, 6), y: expect.closeTo(142.6794919243, 6),
    use: PointUse.INSIDE });
  expect(points.slice(316)).toHaveLength(6);
  for (const point of points) expect(point).toBeDefined();
});
