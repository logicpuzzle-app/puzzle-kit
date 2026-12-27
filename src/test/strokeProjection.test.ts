import { expect, it } from 'vitest';
import { cellPaths } from '../constraints/helpers/cellPaths';
import { borders, lattice } from '../constraints/helpers/lattice';
import { validationQueries } from '../constraints/helpers/validationQueries';
import { createPuzzleStore } from '../store/puzzleStore';
import type { LineElement } from '../types';
import { validationFixture } from './validationFixture';

const line = (id: string, from: string, to: string): LineElement => ({
  id, from, to, fromType: 'vertex', toType: 'vertex', layer: 'answer',
  lineTarget: 'edge', style: 'solid', thickness: 'normal', color: '#000',
});

it('projects whole strokes to the current board in drawing order, alongside single and legacy edges', () => {
  const { ctx, problem } = validationFixture();
  const b = lattice(ctx)!;
  const geometry = borders(ctx, b, problem)!;
  const back = line('back', 'vertex-99-99', 'b|c');
  const east = line('east', 'a', 'vertex-99-99');
  const west = line('west', 'b|c', 'a');
  const [[first], [second]] = geometry.resolveLines([east, west])!;
  expect(first.cells).toHaveLength(2);
  expect(second.cells).toHaveLength(2);
  const legacy: LineElement = { id: 'legacy', layer: 'answer', style: 'solid',
    thickness: 'normal', color: '#000', edgeId: first.id, lineTarget: 'edge' };
  expect(geometry.resolveLines([legacy, back, west, { ...east, edgeId: first.id },
    { ...back, from: back.to, to: back.from }])).toEqual([[first], [first, second], [second], [first], [second, first]]);
  expect(geometry.resolveLines([{ ...back, to: 'A' }])?.[0]).toHaveLength(1);
  for (const edit of [{ edgeId: second.id }, { from: 'vertex-1-1' }, { fromType: 'cell' as const },
    { from: undefined }, { to: 'a|b' }, { edgeId: 'old' }]) {
    expect(geometry.resolveLines([legacy, { ...back, ...edit }]), JSON.stringify(edit)).toBeNull();
  }
  // Index-free polygons still support direct endpoint and legacy edge references.
  ctx.topology.vertices.get('a')!.index = null;
  const changed = borders(ctx, b, problem)!;
  expect(changed.resolveLines([legacy, east])).toEqual([[first], [first]]);
  expect(changed.resolveLines([back])).toBeNull();
});

it('separates equal cell and vertex keys and refuses ambiguous or moved wall references', () => {
  const { ctx, problem, answer } = validationFixture();
  const b = lattice(ctx)!;
  const wall = { ...line('w', 'a|b', 'A'), layer: 'problem' as const, lineTarget: undefined };
  problem.lines.w = wall;
  expect(borders(ctx, b, problem)).not.toBeNull();
  problem.lines.w = { ...wall, fromType: undefined, toType: undefined };
  expect(borders(ctx, b, problem)).toBeNull();
  problem.lines = {};
  answer.lines.w = line('w', 'a|b', 'A');
  expect(validationQueries(ctx).methods.getEdgeLines().has('w')).toBe(true);
  // Shift the vertex row but leave the cell incidence behind.
  for (const v of ctx.topology.vertices.values()) {
    const [row, col] = v.index!;
    v.index = [row! + 1, col];
  }
  const moved = validationQueries(ctx);
  expect(moved.methods.getEdgeLines().size).toBe(0);
  expect(moved.unresolved()).toBe(true);
});

it('preserves weights and directions through a turn and rejects partial overlaps', () => {
  const store = createPuzzleStore().useStore;
  store.getState().newPuzzle({ gridType: 'square', rows: 3, cols: 4 });
  store.getState().setGrid({ marginLeft: 2, marginTop: 1 });
  const { grid, puzzle } = store.getState();
  const ctx = { grid, puzzle: structuredClone(puzzle), topology: null, referenceMode: 'grid' as const };
  const board = lattice(ctx)!;
  const center = (id: string, from: string, to: string): LineElement => ({
    ...line(id, from, to), fromType: 'cell', toType: 'cell', lineTarget: 'cell',
  });
  const left = board.cell(0, 0)!.id, right = board.cell(0, 3)!.id;
  const bottom = board.cell(2, 0)!.id, inner = board.cell(0, 1)!.id;
  const records = ctx.puzzle.answer.lines;
  records.h = { ...center('h', right, left), style: 'double' };
  records.v = center('v', left, bottom);
  expect(cellPaths(ctx, board)).toBeNull();
  const trace = cellPaths(ctx, board, true)!;
  expect(trace.segments.size).toBe(5);
  for (const id of trace.segments.keys()) expect(trace.edges.edges.get(id)?.cells).toHaveLength(2);
  expect([...trace.neighbors.get(inner)!.values()]).toEqual([2, 2]);
  const { getCellLines } = validationQueries(ctx).methods;
  const turn = getCellLines(0, 0);
  expect(turn).toEqual({ count: 2, directions: new Set(['right', 'down']), isCurve: true, isStraight: false });
  turn.directions.clear();
  expect(getCellLines(0, 0).directions.size).toBe(2);
  expect(getCellLines(0, 2)).toMatchObject({ count: 2, isCurve: false, isStraight: true });
  expect(getCellLines(2, 0).directions).toEqual(new Set(['up']));
  expect(getCellLines(2, 3).count).toBe(0);
  records.x = center('x', inner, right);
  expect(cellPaths(ctx, board, true)).toBeNull();
  delete records.x;
  const withGap = { ...ctx, grid: { ...grid, voidCells: [inner] } };
  expect(cellPaths(withGap, lattice(withGap)!, true)).toBeNull();
});
