import { triangleNumbers } from '../algorithms/triangles.js';

/**
 * Select a triangle within a row from its local pixel coordinates.
 * Each half-cell-wide strip intersects two triangles separated by a diagonal.
 * rowParity is the row number for a rectangular grid, and zero for a pyramid
 * because every pyramid row starts with an upward triangle.
 */
export function getTriangleColumnAtPixel(
  x: number,
  yWithinRow: number,
  size: number,
  rowParity: number,
): number {
  return triangleNumbers('column', x, yWithinRow, { size, flag: rowParity })[0];
}
