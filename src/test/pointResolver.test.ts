import { describe, it, expect } from 'vitest';
import type { GridConfig } from '../types';
import { squareGridToTopology } from '../utils/topology/regular/square';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { createPuzzleStore } from '../store/puzzleStore';
import { resolveCell, resolveGridPoint, resolveTarget } from '../utils/pointResolver';

const baseGrid: GridConfig = {
  rows: 2,
  cols: 2,
  cellSize: 10,
  outerPadding: 0,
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

describe('mixed target selection', () => {
  const regular = { grid: baseGrid, useTopology: false, topology: null };
  function imported() {
    const store = createPuzzleStore().useStore;
    expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
    const state = store.getState();
    return { grid: state.grid, useTopology: true, topology: state.topology! };
  }

  it('uses tool order for a point and fixed cell, vertex, edge priority for a line', () => {
    const ctx = imported();
    const at = { x: 52, y: 36 };
    const cell = { id: 'a|b', type: 'cell', position: { x: 52, y: 52 } };
    const edge = { id: 'a|b', type: 'edge', position: { x: 52, y: 20 } };
    expect(resolveTarget(at, ctx, ['edge', 'cell'])).toEqual({ ...edge, distance: 16 });
    expect(resolveTarget(at, ctx, ['cell', 'cell', 'edge', 'vertex'])).toEqual({ ...cell, distance: 16 });
    expect(resolveGridPoint(at, ctx, ['edge', 'cell'])).toEqual(cell);
    const corner = { x: 36, y: 20 };
    expect(resolveTarget(corner, ctx, ['edge', 'vertex'])?.type).toBe('edge');
    expect(resolveGridPoint(corner, ctx, ['edge', 'vertex'])).toEqual({
      id: 'a|b', type: 'vertex', position: { x: 20, y: 20 },
    });
  });

  it('keeps the inclusive site radius separate from polygon containment and the strict line radius', () => {
    const ctx = imported();
    const p = { x: 23, y: 24 };
    expect(resolveTarget(p, ctx, ['vertex', 'cell'], { maxDistance: 5 })).toMatchObject({
      id: 'a|b', type: 'vertex', distance: 5,
    });
    expect(resolveTarget(p, ctx, ['vertex', 'cell'], { maxDistance: 4 })?.type).toBe('cell');
    expect(resolveGridPoint(p, ctx, ['vertex', 'cell'], false, { maxDistance: 5 })).toBeNull();
    expect(resolveGridPoint(p, ctx, ['vertex', 'cell'], false, { maxDistance: 5.01 })?.type).toBe('vertex');
    expect(resolveTarget({ x: 3, y: 4 }, regular, ['vertex'], { maxDistance: 5 })?.distance).toBe(5);
  });

  it('distinguishes half lines, ordinary lines and single cell or vertex input', () => {
    const p = { x: 5, y: 4 };
    expect(resolveGridPoint(p, regular, ['edge'])).toBeNull();
    expect(resolveGridPoint(p, regular, ['edge'], true)?.type).toBe('edge');
    // Both edge midpoints are equally near the diagonal. Neither wins.
    expect(resolveGridPoint({ x: 0.5, y: 0.5 }, regular, ['cell', 'edge'], true)).toBeNull();
    const q = { x: 0.75, y: 0.5 };
    expect(resolveGridPoint(q, regular, ['cell'])?.type).toBe('cell');
    expect(resolveGridPoint(q, regular, ['cell', 'edge'], true)?.type).toBe('edge');
    expect(resolveGridPoint(q, regular, ['cell', 'edge'])).toBeNull();
    expect(resolveTarget({ x: 5, y: 5 }, regular, ['vertex', 'edge'])).toBeNull();
  });

  it('reads the current coordinates and rejects stale references and absent topology', () => {
    const ctx = imported();
    const at = { x: 20, y: 20 };
    const vertex = ctx.topology.vertices.get('a|b')!;
    expect(resolveTarget(at, ctx, ['vertex'])?.distance).toBe(0);
    ctx.topology.vertices.set(vertex.id, { ...vertex, position: { x: 22, y: 20 } });
    expect(resolveTarget(at, ctx, ['vertex'])?.distance).toBe(2);
    ctx.topology.vertices.set(vertex.id, { ...vertex, id: 'cell-0-0' });
    expect(resolveGridPoint(at, ctx, ['vertex'])).toBeNull();
    expect(resolveTarget(at, ctx, ['vertex'])).toBeNull();
    expect(resolveTarget(at, { ...ctx, topology: null }, ['cell', 'vertex', 'edge'])).toBeNull();
    expect(resolveGridPoint({ ...at, y: NaN }, ctx, ['cell', 'vertex'])).toBeNull();
    expect(resolveTarget(at, ctx, [])).toBeNull();
  });
});

describe('pointResolver', () => {
  describe('standard grid bounds', () => {
    it('returns null when point is outside grid bounds', () => {
      const result = resolveCell(
        { x: -5, y: 5 },
        { grid: baseGrid, useTopology: false, topology: null }
      );
      expect(result).toBeNull();
    });

    it('returns cell when point is inside grid bounds', () => {
      const result = resolveCell(
        { x: 5, y: 5 },
        { grid: baseGrid, useTopology: false, topology: null }
      );
      expect(result?.cellId).toBe('cell-0-0');
    });
  });

  describe('topology outboard handling', () => {
    const grid: GridConfig = {
      ...baseGrid,
      rows: 2,
      cols: 2,
      marginTop: 1,
    };
    const topology = squareGridToTopology(grid);

    it('skips outboard cell when allowOutboard is false', () => {
      const result = resolveCell(
        { x: 5, y: 5 },
        { grid, useTopology: true, topology },
        { allowOutboard: false }
      );
      expect(result).toBeNull();
    });

    it('returns outboard cell when allowOutboard is true', () => {
      const result = resolveCell(
        { x: 5, y: 5 },
        { grid, useTopology: true, topology },
        { allowOutboard: true }
      );
      expect(result?.cellId).toBe('cell-0-0');
      expect(result?.outboard).toBe(true);
    });

    it('respects allowOutboard for grid point resolution', () => {
      const withoutOutboard = resolveGridPoint(
        { x: 5, y: 5 },
        { grid, useTopology: true, topology },
        ['cell'],
        false,
        { allowOutboard: false }
      );
      const withOutboard = resolveGridPoint(
        { x: 5, y: 5 },
        { grid, useTopology: true, topology },
        ['cell'],
        false,
        { allowOutboard: true }
      );
      expect(withoutOutboard).toBeNull();
      expect(withOutboard?.id).toBe('cell-0-0');
    });
  });

  describe('gaps inside the topology bounds', () => {
    // A void cell is removed from the topology, leaving a hole inside the bounding box.
    // isPointInBounds still accepts points in that hole, so the nearest-cell fallback
    // decides what happens there.
    const grid: GridConfig = { ...baseGrid, rows: 3, cols: 3, voidCells: ['cell-1-1'] };
    const topology = squareGridToTopology(grid);
    const holeCenter = { x: 15, y: 15 };

    it('does not resolve a cell for a point inside an excluded hole', () => {
      // Regression: the fallback ran unbounded, so clicking the excluded (grey) area
      // snapped to an adjacent cell and edited it.
      const result = resolveCell(holeCenter, { grid, useTopology: true, topology });
      expect(result).toBeNull();
    });

    it('still resolves points that lie inside a real cell', () => {
      const result = resolveCell({ x: 5, y: 5 }, { grid, useTopology: true, topology });
      expect(result?.cellId).toBe('cell-0-0');
    });

    it('honours an explicit maxDistance for a unique fallback snap', () => {
      const ctx = { grid, useTopology: true, topology };
      // Still inside the hole, one unit nearer the top neighbor.
      const at = { x: 15, y: 14 };
      expect(resolveCell(at, ctx)).toBeNull();
      expect(resolveCell(at, ctx, { maxDistance: 9 })).toBeNull();
      expect(resolveCell(at, ctx, { maxDistance: 1000 })?.center).toEqual({ x: 15, y: 5 });
    });

    it('does not let a large radius break the four-way tie in the center of a hole', () => {
      const ctx = { grid, useTopology: true, topology };
      expect(resolveCell(holeCenter, ctx, { maxDistance: 1000 })).toBeNull();
    });
  });
});
