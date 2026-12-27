import { describe, it, expect } from 'vitest';
import {
  generateGridPoints,
  getCellId,
  getVertexId,
  getEdgeHId,
  getEdgeVId,
  getCellIndexById,
  getVertexIndexById,
  findNearestCell,
  findNearestVertex,
  findNearestEdge,
  snapToGrid,
  getAdjacentCells,
  getDiagonalCells,
  getCellCenter,
  getCellCorners,
  getEdgePosition,
  getVertexPosition,
  getGridDimensions,
  isPointInGrid,
} from '../utils/gridUtils';
import { parseEdgeId } from '../utils/gridIds';
import type { GridConfig } from '../types';

const defaultGrid: GridConfig = {
  rows: 10,
  cols: 10,
  cellSize: 40,
  outerPadding: 20,
  showGrid: true,
  gridStyle: 'normal',
  gridType: 'square',
  marginTop: 0,
  marginBottom: 0,
  marginLeft: 0,
  marginRight: 0,
  frameStyle: 'normal',
  frameColor: '#000000',
  gridColor: '#000000',
  backgroundColor: '#ffffff',
};

describe('gridUtils', () => {
  describe('ID lookup', () => {
    it('looks up valid cell IDs (including margin cells)', () => {
      const grid: GridConfig = { ...defaultGrid, rows: 3, cols: 3, marginTop: 1, marginLeft: 2 };
      expect(getCellIndexById('cell-0-0', grid)).toEqual({ row: 0, col: 0 });
      // Margin cells can use negative indices in IDs
      expect(getCellIndexById('cell--1--2', grid)).toEqual({ row: -1, col: -2 });
    });

    it('returns null for unknown cell ID', () => {
      expect(getCellIndexById('invalid', defaultGrid)).toBeNull();
      expect(getCellIndexById('vertex-0-0', defaultGrid)).toBeNull();
    });

    it('looks up valid vertex IDs', () => {
      const grid: GridConfig = { ...defaultGrid, rows: 3, cols: 3 };
      expect(getVertexIndexById('vertex-3-3', grid)).toEqual({ row: 3, col: 3 });
    });

    it('returns null for unknown vertex ID', () => {
      expect(getVertexIndexById('cell-0-0', defaultGrid)).toBeNull();
    });

    it('parses valid horizontal edge ID', () => {
      expect(parseEdgeId('edge-h-3-5')).toEqual({ type: 'h', row: 3, col: 5 });
      expect(parseEdgeId('edge-h-0-0')).toEqual({ type: 'h', row: 0, col: 0 });
    });

    it('parses valid vertical edge ID', () => {
      expect(parseEdgeId('edge-v-3-5')).toEqual({ type: 'v', row: 3, col: 5 });
      expect(parseEdgeId('edge-v-0-0')).toEqual({ type: 'v', row: 0, col: 0 });
    });

    it('returns null for invalid edge ID', () => {
      expect(parseEdgeId('cell-0-0')).toBeNull();
      expect(parseEdgeId('vertex-0-0')).toBeNull();
      expect(parseEdgeId('edge-0-0')).toBeNull();
      expect(parseEdgeId('')).toBeNull();
    });
  });

  describe('findNearestCell', () => {

    it('finds correct cell for different position', () => {
      const point = { x: 100, y: 100 }; // Should be in cell (2, 2) - accounting for padding
      const result = findNearestCell(point, defaultGrid);
      expect(result).toEqual({ row: 2, col: 2 });
    });

    it('returns null for point outside grid', () => {
      const point = { x: 500, y: 500 }; // Outside 10x10 grid
      const result = findNearestCell(point, defaultGrid);
      expect(result).toBeNull();
    });

    it('returns null for negative coordinates', () => {
      const point = { x: -10, y: -10 };
      const result = findNearestCell(point, defaultGrid);
      expect(result).toBeNull();
    });
  });

  describe('findNearestVertex', () => {
    it('finds vertex when point is close', () => {
      const point = { x: 22, y: 22 }; // Close to vertex (0,0) at (20, 20)
      const result = findNearestVertex(point, defaultGrid, 10);
      expect(result).toEqual({ row: 0, col: 0 });
    });

    it('returns null when point is too far', () => {
      const point = { x: 40, y: 40 }; // Cell center, far from any vertex
      const result = findNearestVertex(point, defaultGrid, 5);
      expect(result).toBeNull();
    });
  });

  describe('isPointInGrid', () => {
    it('returns true for point inside grid', () => {
      const point = { x: 100, y: 100 };
      expect(isPointInGrid(point, defaultGrid)).toBe(true);
    });

    it('returns false for point outside grid', () => {
      const point = { x: 500, y: 500 };
      expect(isPointInGrid(point, defaultGrid)).toBe(false);
    });

    it('returns true for point on boundary', () => {
      const point = { x: 20, y: 20 }; // Top-left corner
      expect(isPointInGrid(point, defaultGrid)).toBe(true);
    });
  });
});

it('generates a rectangular board with stable IDs, positions and dimensions', () => {
  const grid = { ...defaultGrid, rows: 2, cols: 3 };
  const points = generateGridPoints(grid);
  expect(points).toHaveLength(35); // 6 cells, 12 vertices, 9 horizontal and 8 vertical edges
  expect(points.find(p => p.id === getCellId(1, 2))).toMatchObject({ id: 'cell-1-2', type: 'cell', x: 120, y: 80 });
  expect(points.find(p => p.id === getVertexId(2, 3))).toMatchObject({ id: 'vertex-2-3', type: 'vertex', x: 140, y: 100 });
  expect(points.find(p => p.id === getEdgeHId(1, 2))).toMatchObject({ id: 'edge-h-1-2', x: 120, y: 60 });
  expect(points.find(p => p.id === getEdgeVId(1, 2))).toMatchObject({ id: 'edge-v-1-2', x: 100, y: 80 });
  expect(getCellCenter(1, 2, grid)).toEqual({ x: 120, y: 80 });
  expect(getVertexPosition(2, 3, grid)).toEqual({ x: 140, y: 100 });
  expect(getGridDimensions(grid)).toEqual({ width: 160, height: 120 });
});

// Hits select an entity. Free snapping returns coordinates and can also
// round a halfway point or continue beyond the last entity on a board.
describe('rectangular drawing through WebAssembly', () => {
  it('preserves physical origins and logical margins without using IDs for coordinates', () => {
    const grid = { ...defaultGrid, rows: 2, cols: 3, marginLeft: 2, marginTop: 1, marginRight: 1, marginBottom: 2,
      outerPadding: 7, cellSize: 10, exportPaddingLeft: 0.5, exportPaddingRight: 1.25, exportPaddingTop: 3 };
    expect(getGridDimensions(grid)).toEqual({ width: 75.75, height: 67 });
    expect(getCellCenter(0, 0, grid)).toEqual({ x: 32, y: 22 });
    expect(getCellCorners(-1, -2, grid)).toEqual([{ x: 7, y: 7 }, { x: 17, y: 7 }, { x: 17, y: 17 }, { x: 7, y: 17 }]);
    expect(getVertexPosition(1, 2, grid)).toEqual({ x: 27, y: 17 });
    expect(getEdgePosition('h', 0, 0, grid)).toEqual({ x: 12, y: 7 });
    expect(getEdgePosition('v', 0, 0, grid)).toEqual({ x: 7, y: 12 });
    const points = generateGridPoints(grid);
    expect(points[0]).toMatchObject({ type: 'cell', x: 12, y: 12 });
    expect(points[6]).toMatchObject({ type: 'vertex', x: 7, y: 7 });
    expect(points[18]).toMatchObject({ type: 'edge-h', x: 12, y: 7 });
    expect(points[27]).toMatchObject({ type: 'edge-v', x: 7, y: 12 });
    expect(points.map(p => p.type)).toEqual([
      ...Array(6).fill('cell'), ...Array(12).fill('vertex'), ...Array(9).fill('edge-h'), ...Array(8).fill('edge-v'),
    ]);
  });

  it('never retains an old position or a caller-owned point when the same board changes', () => {
    const grid = { ...defaultGrid, rows: 3, cols: 260 };
    const first = generateGridPoints(grid);
    getCellCenter(0, 0, grid).x = 1234;
    const corners = getCellCorners(0, 0, grid);
    corners[1].y = 456;
    expect(getCellCenter(0, 0, grid)).toEqual({ x: 40, y: 40 });
    expect(getCellCorners(0, 0, grid)[1].y).toBe(20);
    grid.cellSize = 10;
    grid.outerPadding = 5;
    grid.marginTop = 1;
    grid.marginLeft = 2;
    for (const col of [0, 253, 254, 255, 256, 259, -2, -1, 0]) {
      expect(getCellCenter(1, col, grid)).toEqual({ x: 30 + col * 10, y: 30 });
      expect(getCellCorners(1, col, grid)[2]).toEqual({ x: 35 + col * 10, y: 35 });
    }
    const moved = generateGridPoints(grid);
    expect(moved[0]).toMatchObject({ id: first[0].id, x: 10, y: 10 });
    expect(first[0]).toMatchObject({ x: 40, y: 40 });
    const frame = getGridDimensions(grid);
    grid.exportPaddingBottom = 9.25;
    grid.marginRight = 1;
    expect(getGridDimensions(grid)).toEqual({ width: frame.width + 10, height: frame.height + 9.25 });
  });

  it('rejects malformed geometry even after a matching strip has been used', () => {
    getVertexPosition(2, 2, defaultGrid);
    for (const bad of [2.5, NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
      expect(() => getVertexPosition(bad, 2, defaultGrid)).toThrow(RangeError);
      expect(() => getCellCorners(2, bad, defaultGrid)).toThrow(RangeError);
    }
    expect(() => getCellCenter(0, 0, { ...defaultGrid, cellSize: 0 })).toThrow(RangeError);
    expect(() => getGridDimensions({ ...defaultGrid, marginTop: -1 })).toThrow(RangeError);
    expect(getVertexPosition(2, 2, defaultGrid)).toEqual({ x: 100, y: 100 });
  });
});

describe('rectangular picking through WebAssembly', () => {
  const grid = { ...defaultGrid, rows: 2, cols: 3, cellSize: 20, outerPadding: 5,
    marginTop: 1, marginRight: 1, marginBottom: 2, marginLeft: 2 };

  it('separates the frame, outer cells and the logical puzzle', () => {
    const p = { x: 45, y: 25 };
    expect(findNearestCell(p, grid)).toEqual({ row: 0, col: 0 });
    expect(findNearestCell({ ...p, x: 44.9 }, grid)).toBeNull();
    expect(findNearestCell({ ...p, x: 44.9 }, grid, true)).toEqual({ row: 0, col: -1 });
    const last = { x: 125, y: 105 };
    expect(isPointInGrid(last, grid)).toBe(true);
    expect(findNearestCell(last, grid, true)).toBeNull();
    expect(findNearestVertex(last, grid, 0)).toEqual({ row: 5, col: 6 });
    expect(findNearestCell(p, { ...grid, marginLeft: 1 })).toEqual({ row: 0, col: 1 });
    expect(findNearestCell(p, grid)).toEqual({ row: 0, col: 0 });
  });

  it('keeps all four frame sides, includes the hit radius and refuses ties', () => {
    expect(findNearestVertex({ x: 8, y: 9 }, grid, 5)).toEqual({ row: 0, col: 0 });
    expect(findNearestVertex({ x: 8, y: 9 }, grid, 4.99)).toBeNull();
    expect(findNearestEdge({ x: 15, y: 5 }, grid, 0)).toEqual({ row: 0, col: 0, type: 'h' });
    expect(findNearestEdge({ x: 15, y: 105 }, grid, 0)).toEqual({ row: 5, col: 0, type: 'h' });
    expect(findNearestEdge({ x: 5, y: 15 }, grid, 0)).toEqual({ row: 0, col: 0, type: 'v' });
    expect(findNearestEdge({ x: 125, y: 15 }, grid, 0)).toEqual({ row: 0, col: 6, type: 'v' });
    expect(findNearestEdge({ x: 5, y: 5 }, grid, Infinity)).toBeNull();
    expect(findNearestEdge({ x: 15, y: 15 }, grid, Infinity)).toBeNull();
    expect(findNearestVertex({ x: 15, y: 5 }, grid, 10)).toBeNull();
    expect(findNearestVertex({ x: 15.01, y: 5 }, grid, 10)).toEqual({ row: 0, col: 1 });
  });

  it('snaps by coordinate even when there is no unique target', () => {
    const at = { x: 15, y: 15 };
    expect(snapToGrid(at, grid, 'cell')).toEqual(at);
    expect(snapToGrid(at, grid, 'vertex')).toEqual({ x: 25, y: 25 });
    expect(snapToGrid(at, grid, 'edge-h')).toEqual({ x: 15, y: 25 });
    expect(snapToGrid(at, grid, 'edge-v')).toEqual({ x: 25, y: 15 });
    expect(snapToGrid({ x: -5, y: -25 }, grid, 'vertex')).toEqual({ x: 5, y: -15 });
  });

  it('keeps logical neighbor order and does not wrap into margins', () => {
    expect(getAdjacentCells(0, 1, grid)).toEqual([
      { row: 1, col: 1 }, { row: 0, col: 0 }, { row: 0, col: 2 },
    ]);
    expect(getDiagonalCells(1, 1, grid)).toEqual([{ row: 0, col: 0 }, { row: 0, col: 2 }]);
    expect(getAdjacentCells(0, 0, { ...grid, rows: 1, cols: 1 })).toEqual([]);
  });

  it('does not coerce invalid coordinates, margins or thresholds into a live pick', () => {
    const p = { x: 5, y: 5 };
    for (const change of [{ rows: 0 }, { cols: 1.5 }, { cellSize: 0 }, { cellSize: Infinity },
      { outerPadding: NaN }, { marginLeft: -1 }, { marginTop: Infinity }]) {
      const broken = { ...grid, ...change };
      expect(findNearestCell(p, broken, true)).toBeNull();
      expect(findNearestVertex(p, broken, 10)).toBeNull();
      expect(findNearestEdge(p, broken, 12)).toBeNull();
      expect(isPointInGrid(p, broken)).toBe(false);
      expect(snapToGrid(p, broken, 'cell')).toEqual(p);
    }
    expect(findNearestEdge({ x: NaN, y: 15 }, grid)).toBeNull();
    expect(findNearestVertex(p, grid, NaN)).toBeNull();
  });
});
