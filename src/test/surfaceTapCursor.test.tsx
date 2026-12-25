import { act, cleanup, renderHook } from '@testing-library/react';
import type { PointerEvent } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { useCanvasInteraction } from '../hooks/useCanvasInteraction';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import type { Point } from '../types';
import { resolveCell } from '../utils/pointResolver';
import opaque from '../../e2e/fixtures/line-opaque-board.json';
import split from '../../e2e/fixtures/split-board.json';

afterEach(cleanup);

function setup(pointerType = 'touch') {
  const store = createPuzzleStore().useStore;
  // This cell and a different vertex deliberately share an ID.
  const file = JSON.stringify(opaque).replaceAll('vertex/@0', 'opaque/β');
  expect(store.getState().importPuzzle(file)).toBe(true);
  store.getState().setActiveLayer('problem');
  store.getState().setTool('surface-fill', 'surface');
  const target = store.getState().topology!.cells.get('opaque/β')!;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setPointerCapture = () => {};
  svg.hasPointerCapture = () => false;
  const { result } = renderHook(() => useCanvasInteraction({ svgRef: { current: svg } }), {
    wrapper: ({ children }) => <PuzzleStoreProvider store={store}>{children}</PuzzleStoreProvider>,
  });
  const event = (p: Point, type: string, pointerId: number) => ({
    type, pointerType, pointerId, clientX: p.x, clientY: p.y, currentTarget: svg, preventDefault() {},
  }) as PointerEvent;
  const down = (p = target.center, id = 1) => act(() => result.current.handlePointerDown(event(p, 'pointerdown', id)));
  const up = (p = target.center, id = 1, type = 'pointerup') => act(() => result.current.handlePointerUp(event(p, type, id)));
  const move = (p: Point) => act(() => result.current.handlePointerMove(event(p, 'pointermove', 1)));
  return { store, target, file, down, move, up };
}

it.each(['touch', 'pen'])('selects exactly the cell painted by %s without replaying the stroke', pointer => {
  const { store, target, down, up } = setup(pointer);
  const previous = store.getState().topology!.cells.get('cell-2-2')!;
  act(() => store.getState().setCursorCell(previous.id));
  down();
  expect(store.getState().cursorCell).toBe(previous.id);
  up();
  expect(store.getState().cursorCell).toBe(target.id);
  const painted = store.getState().puzzle.problem.surfaces;
  expect(Object.values(painted).map(s => s.cellId)).toEqual([target.id]);
  up();
  act(() => store.getState().undo());
  expect(store.getState().puzzle.problem.surfaces).toEqual({});
  expect(store.getState().canUndo()).toBe(false);
  act(() => store.getState().redo());
  expect(store.getState().puzzle.problem.surfaces).toEqual(painted);
  act(() => store.getState().setCursorCell(previous.id));
  down(); up();
  expect(store.getState().puzzle.problem.surfaces).toEqual({});
  expect(store.getState().cursorCell).toBe(target.id);
});

it('keeps the actual split cell selected when placing an answer dot', () => {
  const { store, down, up } = setup();
  act(() => {
    expect(store.getState().importPuzzle(JSON.stringify(split))).toBe(true);
    store.getState().addSplitLine('room/a', 'NW!', 'crossing|center');
    store.getState().setActiveLayer('answer');
    store.getState().setTool('surface-dot', 'surface');
  });
  const cut = store.getState().topology!.editOperations![0];
  if (cut.kind !== 'split') throw new Error('Missing cut');
  const cell = store.getState().topology!.cells.get(cut.cellIds[0])!;
  down(cell.center); up(cell.center);
  expect(Object.values(store.getState().puzzle.answer.surfaces)).toMatchObject([{ cellId: cell.id, displayMode: 'dot' }]);
  expect(store.getState().cursorCell).toBe(cell.id);
});

it('uses the grid adapter only on an explicitly legacy board', () => {
  const { store, down, up, target } = setup();
  act(() => { store.getState().setUseTopology(false); });
  expect(store.getState().useTopology).toBe(false);
  const cell = resolveCell(target.center, store.getState())!;
  down(); up();
  expect(Object.values(store.getState().puzzle.problem.surfaces)).toMatchObject([{ cellId: cell.cellId }]);
  expect(store.getState().cursorCell).toBe(cell.cellId);
});

it('does not select a cell for a vertex with the same ID', () => {
  const { store, target, down, up } = setup();
  act(() => store.getState().setToolSettings({ surfaceTarget: 'vertex' }));
  const point = store.getState().topology!.vertices.get(target.id)!.position;
  down(point); up(point);
  expect(Object.values(store.getState().puzzle.problem.vertexSurfaces ?? {})).toMatchObject([{ vertexId: target.id }]);
  expect(store.getState().cursorCell).toBeNull();
});

it('selects one cell when a new color replaces the previous mark', () => {
  const { store, target, down, up } = setup();
  act(() => {
    store.getState().addSurface({ cellId: target.id, layer: 'problem', color: '#47156a' });
    store.getState().setToolSettings({ color: '#0000ff' });
  });
  down(); up();
  expect(Object.values(store.getState().puzzle.problem.surfaces)).toMatchObject([{ cellId: target.id, color: '#0000ff' }]);
  expect(store.getState().cursorCell).toBe(target.id);
  act(() => store.getState().undo());
  expect(Object.values(store.getState().puzzle.problem.surfaces)).toMatchObject([{ cellId: target.id, color: '#47156a' }]);
});

it('keeps the previous selection when a line prevents shading the tapped cell', () => {
  const { store, target, down, up } = setup();
  const neighbor = store.getState().topology!.cells.get(target.adjacentCells[0])!;
  act(() => {
    store.getState().setActiveLayer('answer');
    store.getState().setToolSettings({ inputConstraint: 'noAdjacent' });
    store.getState().setCursorCell(neighbor.id);
    store.getState().addLine({ from: target.id, to: neighbor.id, fromType: 'cell', toType: 'cell',
      lineTarget: 'cell', layer: 'answer', color: '#000000', style: 'solid', thickness: 'normal' });
  });
  expect(Object.keys(store.getState().puzzle.answer.lines)).toHaveLength(1);
  down(); up();
  expect(store.getState().puzzle.answer.surfaces).toEqual({});
  expect(store.getState().cursorCell).toBe(neighbor.id);
});

it('does not select a long press as a tap', () => {
  const { store, down, up } = setup();
  down();
  const time = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 600);
  try { up(); } finally { time.mockRestore(); }
  expect(store.getState().cursorCell).toBeNull();
});

it.each(['cancel', 'pan', 'drag', 'second contact', 'tool change', 'layer change', 'new document', 'outside',
  'resized', 'missing topology', 'reference mode', 'excluded'])(
  'does not move the cursor for an interrupted or unrelated stroke (%s)', mode => {
    const { store, target, file, down, up, move } = setup();
    const next = store.getState().topology!.cells.get('cell-2-2')!;
    const p = mode === 'outside' ? { x: -10, y: -10 } : target.center;
    if (mode === 'pan') act(() => store.getState().setPanMode(true));
    down(p);
    if (mode === 'drag') move(next.center);
    if (mode === 'second contact') { down(next.center, 2); up(next.center, 2); }
    if (mode === 'tool change') act(() => store.getState().setTool('surface-dot', 'surface'));
    if (mode === 'layer change') act(() => store.getState().setActiveLayer('answer'));
    if (mode === 'new document') act(() => { expect(store.getState().importPuzzle(file)).toBe(true); });
    if (mode === 'resized') {
      act(() => store.getState().resizeGrid({ cellSize: 60 }));
      expect(store.getState().topology!.cells.get(target.id)!.center).not.toEqual(target.center);
    }
    if (mode === 'missing topology') act(() => store.setState({ topology: null }));
    if (mode === 'reference mode') {
      act(() => { store.getState().setUseTopology(false); });
      expect(store.getState().useTopology).toBe(false);
    }
    if (mode === 'excluded') {
      act(() => store.getState().toggleCellDisabled(target.id));
      expect(store.getState().topology!.cells.has(target.id)).toBe(false);
    }
    const beforeRelease = store.getState().cursorCell;
    up(p, 1, mode === 'cancel' ? 'pointercancel' : 'pointerup');
    expect(store.getState().cursorCell).toBe(beforeRelease);
    expect(store.getState().cursorCell).toBeNull();
  },
);
