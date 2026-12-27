import { expect, it } from 'vitest';
import { pyramidLocal, pyramidSquare, pyramidSquares } from '../algorithms/stackedPyramid';
import { cellArea } from '../components/canvas/cellArea';
import { createPuzzleStore } from '../store/puzzleStore';
import { gridSlots } from '../utils/gridReferences';
import { getCellCenter, getCellIndexMap } from '../utils/gridUtils';
import { resolveBoardPoint, resolveCellPath } from '../utils/lineReferences';
import { isPointInBounds, resolveCell, resolveGridPoint, resolveTarget } from '../utils/pointResolver';
import { retainedCell, pyramidGridTarget } from '../utils/retainedCell';
import { createGridReferenceTopology, restorePyramidMask } from '../utils/topology/gridExclusions';
import { projectBoardReferences } from '../utils/referenceModeMigration';
import legacyHoles from '../../e2e/fixtures/pyramid-legacy-holes.json';
import fixture from '../../e2e/fixtures/pyramid-grid.json';

function setup() {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  const { grid, topology, useTopology } = store.getState();
  expect(useTopology).toBe(false);
  return { store, slots: gridSlots(grid), ctx: { grid, topology: topology!, useTopology } };
}

it('keeps square strips distinct from the packed triangles and clips invalid slots', () => {
  const { ctx: { grid } } = setup();
  const long = { ...grid, rows: 259, cols: 5, cellSize: 26.5, outerPadding: 3.125 };
  const left = pyramidSquares(long, 257, 0, 256)!;
  const right = pyramidSquares(long, 257, 256, 2)!;
  expect(left).toHaveLength(256);
  expect(left[0]).toMatchObject({ col: 0.5, center: { x: 29.625 } });
  expect(left[255].vertices[1]).toEqual(right[0].vertices[0]);
  expect(pyramidLocal(long, 257, right[1].col)).toEqual({ row: 257, col: 257 });
  expect(pyramidSquares(long, 257, 0, 257)).toBeNull();
  expect(pyramidSquares(long, 257, 256, 3)).toBeNull();
  for (const [row, col] of [[-1, 0], [9, 0], [2, -1], [1, 2], [1, 0.5], [1.5, 0], [2, NaN]])
    expect(pyramidSquare(grid, row, col)).toBeNull();
  for (const col of [0, 1, 2, 2.49, 7, Infinity]) expect(pyramidLocal(grid, 5, col)).toBeNull();
  expect(getCellCenter(8, 4, grid).y).toBeLessThan(340);
});

it('round-trips every drawn cell through both reference modes and off-centre hits', () => {
  const { ctx } = setup();
  const { grid, topology } = ctx;
  expect(topology.cells.size).toBe(45);
  expect(isPointInBounds({ x: 200, y: 380.1 }, ctx)).toBe(false);
  for (const [id, { row, col }] of getCellIndexMap(grid)) {
    const center = { x: 200 + (col - row / 2) * 40, y: 40 * row + 40 };
    const cell = retainedCell(id, ctx)!;
    expect(cell.center).toEqual(center);
    expect(resolveCell({ x: center.x + 18.5, y: center.y - 18.5 }, ctx)).toMatchObject({ row, col, cellId: id, center });
    expect(resolveTarget(center, ctx, ['cell'])).toMatchObject({ id, position: center });
    const ref = { id, type: 'cell', position: center };
    expect(resolveGridPoint(center, ctx, ['cell'])).toEqual(ref);
    expect(resolveBoardPoint(id, 'cell', ctx)).toEqual(ref);
    expect(resolveBoardPoint(id, 'vertex', ctx)).toBeNull();
    expect(cellArea(id, ctx)?.polygon).toEqual(cell.boundaryVertices.map(key => topology.vertices.get(key)!.position));
    const native = { ...ctx, useTopology: true };
    expect(resolveCell(center, native)).toMatchObject({ row, col: cell.index![1], cellId: cell.id, center });
    expect(resolveCellPath([id], ctx)).toEqual([center]);
    expect(cellArea(id, native)).toBeNull();
    expect(cellArea(cell.id, ctx)).toBeNull();
    expect(cellArea(id, { ...ctx, topology: null })?.center).toEqual(getCellCenter(row, col, grid));
  }
});

it('binds local slots on the current board only, even with deceptive keys, collisions and moved cells', () => {
  const { ctx, slots, store } = setup();
  const { grid, topology } = ctx;
  const id = slots.cell(5, 1), other = slots.cell(8, 4);
  const cell = retainedCell(id, ctx)!;
  const odd = { ...cell, id: other };
  topology.cells.delete(cell.id);
  topology.cells.set(odd.id, odd);
  topology.cells = new Map([...topology.cells].reverse());
  expect(retainedCell(id, ctx)).toBe(odd);
  expect(retainedCell(other, ctx)).not.toBe(odd);
  expect(retainedCell(other, { ...ctx, useTopology: true })).toBe(odd);
  expect(pyramidGridTarget(grid, topology, cell)).toBeNull();
  expect(resolveCell(cell.center, ctx)?.cellId).toBe(id);
  expect(retainedCell('pyr-999-0', ctx)).toBeNull();
  expect(resolveCellPath([id, 'pyr-999-0'], ctx)).toEqual([]);
  const shifted = { ...odd, center: { x: 149, y: 241 } };
  topology.cells.set(odd.id, shifted);
  expect(resolveBoardPoint(id, 'cell', ctx)?.position).toEqual(shifted.center);
  expect(pyramidGridTarget(grid, topology, odd)).toBeNull();
  const vertexKey = cell.boundaryVertices[0];
  topology.cells.set(vertexKey, { ...shifted, id: vertexKey });
  expect(resolveCell(cell.center, ctx)).toBeNull();
  expect(cellArea(id, ctx)).toBeNull();
  expect(() => projectBoardReferences(store.getState(), true)).toThrow();
  topology.cells.delete(odd.id);
  expect(resolveCell(cell.center, ctx)?.cellId).toBe(id);
  expect(resolveBoardPoint(vertexKey, 'cell', ctx)).toBeNull();
  expect(resolveBoardPoint(vertexKey, undefined, { ...ctx, useTopology: true })).toBeNull();
  topology.cells.set(vertexKey, shifted);
  expect(retainedCell(id, ctx)).toBeNull();
  topology.cells.delete(vertexKey);
  expect(retainedCell(id, ctx)).toBeNull();
  expect(resolveCell(cell.center, ctx)).toBeNull();
});

it('maps holes, disabled cells and outboard flags to staggered slots without affecting their neighbours', () => {
  const { ctx, slots } = setup();
  const grid = { ...ctx.grid, disabledCells: [slots.cell(5, 1)], voidCells: [slots.cell(6, 3)], outboardCells: [slots.cell(3, 1)] };
  const next = { grid, topology: createGridReferenceTopology(grid), useTopology: false };
  for (const [row, col] of [[5, 1], [6, 3]]) {
    const id = slots.cell(row, col);
    const original = retainedCell(id, ctx)!;
    expect(retainedCell(id, next)).toBeNull();
    expect(cellArea(id, next)).toBeNull();
    expect(next.topology.exclusionBase?.cells.has(original.id)).toBe(true);
    expect(resolveCell(original.center, next)).toBeNull();
    expect(retainedCell(slots.cell(row, col + 1), next)).toBeTruthy();
  }
  const outside = slots.cell(3, 1);
  const at = retainedCell(outside, ctx)!.center;
  expect(resolveCell(at, next)).toBeNull();
  expect(resolveCell(at, next, { allowOutboard: true })).toMatchObject({ cellId: outside, outboard: true });
  expect(resolveGridPoint(at, next, ['cell'])).toBeNull();
  expect(resolveGridPoint(at, next, ['cell'], false, { allowOutboard: true })?.id).toBe(outside);
});

it('migrates corners, centres, lines and trial marks both ways with stable annotation IDs and history', () => {
  const { ctx, slots, store } = setup();
  const first = slots.cell(5, 1), next = slots.cell(5, 2);
  const a = retainedCell(first, ctx)!, b = retainedCell(next, ctx)!;
  const edit = store.getState();
  edit.setActiveLayer('problem');
  edit.addNumber({ cellId: first, layer: 'problem', value: '5', position: 'corner', cornerIndex: 2, size: 'medium', color: '#444444' });
  edit.addLine({ from: first, to: next, fromType: 'cell', toType: 'cell', color: '#111111', style: 'solid', thickness: 'normal', layer: 'problem' });
  edit.addSurface({ cellId: next, color: '#333333', layer: 'answer' });
  edit.enterTrial();
  const local = store.getState();
  expect(local.setUseTopology(true)).toEqual({ ok: true });
  const actual = store.getState();
  expect(Object.keys(actual.puzzle.problem.numbers)).toEqual(Object.keys(local.puzzle.problem.numbers));
  expect(Object.values(actual.puzzle.problem.numbers)).toMatchObject([{ cellId: a.id, cornerIndex: 2 }]);
  expect(Object.values(actual.puzzle.problem.lines)).toMatchObject([{ from: a.id, to: b.id }]);
  expect(Object.values(actual.trialStack[0].surfaces)).toMatchObject([{ cellId: b.id }]);
  actual.undo();
  expect(store.getState().useTopology).toBe(false);
  expect(store.getState().puzzle).toEqual(local.puzzle);
  actual.redo();
  expect(store.getState().puzzle).toEqual(actual.puzzle);
  expect(store.getState().setUseTopology(false)).toEqual({ ok: true });
  expect(store.getState().puzzle).toEqual(local.puzzle);
  expect(store.getState().trialStack).toEqual(local.trialStack);
  const restored = createPuzzleStore().useStore;
  expect(restored.getState().importPuzzle(store.getState().exportPuzzle())).toBe(true);
  expect(restored.getState().puzzle).toEqual(local.puzzle);
  expect(resolveCell(a.center, restored.getState())?.cellId).toBe(first);
});

it('restores the Grid mask of a real legacy snapshot, keeping all keys through undo and reload', () => {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(legacyHoles))).toBe(true);
  const state = store.getState();
  const slots = gridSlots(state.grid);
  const full = state.topology!.exclusionBase!;
  expect(state.topology!.cells.size).toBe(13);
  expect([...full.cells.keys()]).toEqual(legacyHoles.topologySettings.topology.exclusionBase.cells.map(([id]) => id));
  expect([...full.vertices.keys()]).toEqual(legacyHoles.topologySettings.topology.exclusionBase.vertices.map(([id]) => id));
  expect([...full.edges.keys()]).toEqual(legacyHoles.topologySettings.topology.exclusionBase.edges.map(([id]) => id));
  for (const [x, y] of [[100, 80], [120, 120]]) expect(resolveCell({ x, y }, state)).toBeNull();
  expect(resolveCell({ x: 80, y: 120 }, state)?.cellId).toBe(slots.cell(2, 0));
  state.setCellDisabled(slots.cell(1, 0), false);
  expect(resolveCell({ x: 100, y: 80 }, store.getState())?.cellId).toBe(slots.cell(1, 0));
  store.getState().undo();
  expect(store.getState().grid.voidCells).toEqual(state.grid.voidCells);
  expect(store.getState().topology!.cells.size).toBe(13);
  const json = store.getState().exportPuzzle();
  const copy = createPuzzleStore().useStore;
  expect(copy.getState().importPuzzle(json)).toBe(true);
  expect(JSON.parse(copy.getState().exportPuzzle()).topologySettings).toEqual(JSON.parse(json).topologySettings);
});

it('repairs missed half-column flags without relabelling a current or unrelated mask', () => {
  const { ctx, slots } = setup();
  const { grid, topology } = ctx;
  const first = slots.cell(5, 1), next = slots.cell(5, 2);
  const hidden = { ...grid, voidCells: [first] };
  const corrected = restorePyramidMask(topology, hidden);
  expect(corrected.cells.size).toBe(44);
  expect(retainedCell(first, { ...ctx, topology: corrected })).toBeNull();
  expect(restorePyramidMask(corrected, hidden)).toBe(corrected);
  const other = createGridReferenceTopology({ ...grid, voidCells: [next] });
  expect(restorePyramidMask(other, hidden)).toBe(other);
  expect(restorePyramidMask(topology, { ...grid, voidCells: ['invalid', first] })).toBe(topology);
  const outboard = restorePyramidMask(topology, { ...grid, outboardCells: [first] });
  expect(retainedCell(first, { ...ctx, topology: outboard })?.outboard).toBe(true);
  expect(retainedCell(next, { ...ctx, topology: outboard })?.outboard).toBeFalsy();
});
