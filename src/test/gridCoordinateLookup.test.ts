// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  pixelToTri, triToPixel, pixelToPyramid, pyramidToPixel, getTriVertices, getPyramidVertices,
  generateTriGridPoints, generatePyramidGridPoints, getPyramidCellPosition,
} from '../types';

describe('public triangle coordinate lookup', () => {
  it('returns the cell at fixed centers for both orientations and row parities', () => {
    for (const [col, row, x, y, isUpward] of [
      [0, 0, 20, 23.0940107676, true],
      [1, 0, 40, 11.5470053838, false],
      [0, 1, 20, 46.1880215352, false],
      [1, 1, 40, 57.7350269190, true],
    ] as const) {
      const center = triToPixel(col, row, 40);
      expect(center).toEqual({ x, y: expect.closeTo(y, 5) });
      expect(pixelToTri(center.x, center.y, 40)).toEqual({ col, row, isUpward });
    }
  });

  it('distinguishes either side of a slanted edge in even and odd rows', () => {
    expect(pixelToTri(30, 5, 40)).toEqual({ col: 1, row: 0, isUpward: false });
    expect(pixelToTri(30, 30, 40)).toEqual({ col: 0, row: 0, isUpward: true });
    expect(pixelToTri(30, 40, 40)).toEqual({ col: 0, row: 1, isUpward: false });
    expect(pixelToTri(30, 60, 40)).toEqual({ col: 1, row: 1, isUpward: true });
  });

  it('assigns a shared diagonal deterministically to the right-hand cell', () => {
    const midY = Math.sqrt(3) * 10;
    expect(pixelToTri(10, midY, 40)).toEqual({ col: 0, row: 0, isUpward: true });
    expect(pixelToTri(30, midY, 40)).toEqual({ col: 1, row: 0, isUpward: false });
  });
});

describe('public pyramid coordinate lookup', () => {
  it('finds the apex and both orientations in a bordered pyramid', () => {
    for (const [row, col, x, y, isUpward] of [
      [0, 0, 100, 92.3760430703, true],
      [1, 0, 80, 127.0170592217, true],
      [1, 1, 100, 115.470053838, false],
      [1, 2, 120, 127.0170592217, true],
    ] as const) {
      const center = pyramidToPixel(row, col, 3, 40, 2);
      expect(center).toEqual({ x, y: expect.closeTo(y, 5) });
      expect(pixelToPyramid(center.x, center.y, 3, 40, 2)).toEqual({ row, col, isUpward });
    }
  });

  it('keeps valid left/right edge halves and rejects space outside the sloping sides', () => {
    expect(pixelToPyramid(45, 169, 3, 40, 2)).toEqual({ row: 2, col: 0, isUpward: true });
    expect(pixelToPyramid(155, 169, 3, 40, 2)).toEqual({ row: 2, col: 4, isUpward: true });
    expect(pixelToPyramid(45, 145, 3, 40, 2)).toBeNull();
    expect(pixelToPyramid(155, 145, 3, 40, 2)).toBeNull();
    expect(pixelToPyramid(100, 0, 3, 40, 2)).toBeNull();
    expect(pixelToPyramid(100, 180, 3, 40, 2)).toBeNull();
  });

  it('supports another cell size with no border', () => {
    expect(pixelToPyramid(20, 11.5470053838, 2, 20, 0)).toEqual({ row: 0, col: 0, isUpward: true });
  });
});

describe('public triangle point layouts', () => {
  it('keeps diagonal ownership across negative strips and scale changes', () => {
    for (const size of [1e-9, 0.5, 1, 37.25, 1e6]) {
      const h = size * Math.sqrt(3) / 2;
      const at = (dx: number) => pixelToTri((-0.25 + dx) * size, -0.5 * h, size);
      expect(at(0)).toEqual({ row: -1, col: -1, isUpward: true });
      expect(at(-1e-12)).toEqual(at(0));
      expect(at(-1e-8)).toEqual({ row: -1, col: -2, isUpward: false });
      expect(at(1e-8)).toEqual(at(0));
    }
  });

  it('orders the tip and both base corners for each orientation', () => {
    const h = 5 * Math.sqrt(3);
    const up = [{ x: 8, y: 7 - h * (2 / 3) }, { x: 3, y: 7 + h / 3 }, { x: 13, y: 7 + h / 3 }];
    const down = [{ x: 8, y: 7 + h * (2 / 3) }, { x: 3, y: 7 - h / 3 }, { x: 13, y: 7 - h / 3 }];
    for (const vertices of [getTriVertices, getPyramidVertices]) {
      expect(vertices(8, 7, 10, true)).toEqual(up);
      expect(vertices(8, 7, 10, false)).toEqual(down);
    }
  });

  it('keeps the original slots and detached adjacency arrays across calls and WASM memory growth', () => {
    const board = generateTriGridPoints(4, 3, 10, 1);
    expect(board).toMatchObject({ nx: 4, ny: 3, nx0: 6, ny0: 5, border: 1 });
    expect(board.centerList).toEqual([7, 8, 9, 10, 13, 14, 15, 16, 19, 20, 21, 22]);
    expect(board.points).toHaveLength(117);
    expect(board.points[7]).toMatchObject({ adjacent: [6, 8, 13], surround: [38, 44, 45], index: [0, 0] });
    expect(board.points[8]).toMatchObject({ adjacent: [7, 9, 2], surround: [45, 38, 39], index: [0, 1] });
    const wide = generateTriGridPoints(2048, 1, 8, 0);
    expect(wide.centerList).toHaveLength(2048);
    expect(wide.points[2047].adjacent).toEqual([2046]);
    const pyramid = generatePyramidGridPoints(4, 10, 2);
    expect(pyramid).toMatchObject({ nx: 7, ny: 4, nx0: 11, ny0: 8 });
    expect(pyramid.points).toHaveLength(51);
    expect(pyramid.points[2]).toMatchObject({ adjacent: [1, 3, 0], surround: [20, 17, 18] });
    expect(board).toEqual(generateTriGridPoints(4, 3, 10, 1));
    board.points[7].adjacent.pop();
    expect(generateTriGridPoints(4, 3, 10, 1).points[7].adjacent).toEqual([6, 8, 13]);
  });

  it('does not return partial lists for malformed sizes and invalid positions', () => {
    expect(pixelToPyramid(1, 2, 3, 0)).toBeNull();
    expect(getPyramidCellPosition(NaN, 2)).toBeNull();
    expect(() => generateTriGridPoints(1e9, 1, 20)).toThrow(RangeError);
    expect(() => generatePyramidGridPoints(3.5, 20)).toThrow(RangeError);
    expect(() => pixelToTri(0, 0, Infinity)).toThrow(RangeError);
  });
});
