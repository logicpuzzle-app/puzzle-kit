import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { faceMesh, hexagons } from '../constraints/helpers/faceMesh';
import { hexRoomEdges } from '../constraints/helpers/hexRoomBorders';
import { polygonBoards, polygonForGrid, type PolygonFormat } from '../constraints/helpers/polygonBoards';

// Captured from 345599f1 before the WASM migration. Only diagram geometry
// is compared. The order of corners, faces, contacts and sites is significant.
function digest(input: unknown) {
  const json = JSON.stringify(input, (_, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]])) : value);
  return createHash('sha256').update(json).digest('hex');
}

const formats = [
  'outlined-cells', 'cube-faces', 'perspective-projection', 'merged-squares',
  'arched-strips', 'subdivided-squares', 'stacked-cubes', 'irregular-tiling', 'rhombuses',
] as const satisfies readonly PolygonFormat[];

it('retains the outline, storage and provider order of all twenty polygon diagrams', () => {
  const actual = Object.fromEntries(formats.map(name => [name, polygonBoards(name)]));
  expect(Object.values(actual).flat()).toHaveLength(20);
  expect(digest(actual)).toBe('19e1fed4820db318eb79f0a528228ad41c80e61b2d1d9e2a55fc5ac3351a2281');
  for (const format of formats) {
    for (const board of polygonBoards(format)) {
      expect(polygonForGrid(format, board.side, board.side)).toBe(board);
      expect(polygonForGrid(format, board.side, board.side + 1)).toBeUndefined();
      expect(Object.isFrozen(board.adj[0])).toBe(true);
      expect(Object.isFrozen(board.faces[0].points[0])).toBe(true);
    }
  }
});

it('preserves the two axial grids and the fixed room divider order', () => {
  const actual = ([['hex-rooms', 5], ['hex-runs', 7], ['hex-runs', 9]] as const).map(([format, side]) => {
    const { faces, size, active, slots } = faceMesh(format, side, side);
    expect(Object.isFrozen(faces[0].points[1])).toBe(true);
    expect(() => faceMesh(format, side, side + 1)).toThrow();
    return { format, size, faces, slots, active: [...active],
      edges: format === 'hex-rooms' ? hexRoomEdges(side, side) : [] };
  });
  expect(digest(actual)).toBe('c71d3aa5a8f3fd591a2508b9c24bb963a4b6cf7ea167d53f1c63c32b0c8fee36');
  expect(Object.isFrozen(hexRoomEdges(5, 5)[0].points)).toBe(true);
  expect(() => hexagons('hex-rooms', 7, 7)).toThrow();
  expect(() => hexagons('hex-runs', 5, 5)).toThrow();
});
