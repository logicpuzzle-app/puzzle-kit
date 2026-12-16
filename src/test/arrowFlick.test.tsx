import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { PointerEvent, ReactNode } from 'react';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { useCanvasInputRouter } from '../hooks/useCanvasInputRouter';
import fixture from '../../e2e/fixtures/split-board.json';

afterEach(cleanup);

function setup() {
  const store = createPuzzleStore().useStore;
  store.getState().setActiveLayer('problem');
  store.getState().setTool('symbol-arrow_N', 'symbol');
  store.getState().setToolSettings({ symbolGridPoints: ['cell'], symbolRotation: 0 });
  const svgRef = { current: document.createElementNS('http://www.w3.org/2000/svg', 'svg') };
  const wrapper = ({ children }: { children: ReactNode }) =>
    <PuzzleStoreProvider store={store}>{children}</PuzzleStoreProvider>;
  const { result } = renderHook(() => useCanvasInputRouter({ svgRef }), { wrapper });
  const event = (clientX: number, clientY: number, type: string) => ({
    clientX, clientY, pointerType: 'mouse', pointerId: 1, button: 0, type,
    currentTarget: svgRef.current, preventDefault() {},
  }) as unknown as PointerEvent;
  const down = (x = 80, y = 80) => act(() => result.current.handlePointerDown(event(x, y, 'pointerdown')));
  const move = (x = 121, y = 80) => act(() => result.current.handlePointerMove(event(x, y, 'pointermove')));
  const up = (type = 'pointerup') => act(() => result.current.handlePointerUp(event(121, 80, type)));
  return { store, result, down, move, up };
}

it.each(['pointerup', 'pointercancel'])('removes the preview on %s even if the tool rotation stays the same', type => {
  const { result, store, down, move, up } = setup();
  down();
  move();
  expect(result.current.symbolPreview).toMatchObject({ x: 80, y: 80, rotation: 90 });
  up(type);
  expect(result.current.symbolPreview).toBeNull();
  const symbols = Object.values(store.getState().puzzle.problem.symbols);
  expect(symbols).toHaveLength(type === 'pointerup' ? 1 : 0);
  if (type === 'pointerup') {
    expect(symbols[0]).toMatchObject({ rotation: 90, pointType: 'cell' });
    act(() => store.getState().undo());
    expect(store.getState().puzzle.problem.symbols).toEqual({});
  }
  down();
  move();
  expect(result.current.symbolPreview).toMatchObject({ rotation: 90 });
  up('pointercancel');
  expect(result.current.symbolPreview).toBeNull();
});

it.each(['layer', 'tool', 'file'] as const)('invalidates a flick when the %s changes and comes back', change => {
  const { result, store, down, move, up } = setup();
  down();
  move();
  act(() => {
    const state = store.getState();
    if (change === 'layer') {
      state.setActiveLayer('answer');
      state.setActiveLayer('problem');
    } else if (change === 'tool') {
      state.setTool('line-normal', 'line');
      state.setTool('symbol-arrow_N', 'symbol');
    } else {
      expect(state.importPuzzle(state.exportPuzzle())).toBe(true);
    }
  });
  up();
  expect(store.getState().puzzle.problem.symbols).toEqual({});
  expect(result.current.symbolPreview).toBeNull();
});

it('rotates an existing arrow without deleting the mark or changing its key', () => {
  const { store, down, move, up } = setup();
  down();
  move();
  up();
  const before = store.getState().puzzle.problem.symbols;
  const ids = Object.keys(before);
  expect(ids).toHaveLength(1);
  const id = ids[0];
  expect(before[id]).toMatchObject({ rotation: 90 });
  down();
  move(80, 122);
  up();
  const after = store.getState().puzzle.problem.symbols;
  expect(Object.keys(after)).toEqual(ids);
  expect(after[id]).toEqual({ ...before[id], rotation: 180 });
  act(() => store.getState().undo());
  expect(store.getState().puzzle.problem.symbols).toEqual(before);
  act(() => store.getState().redo());
  expect(store.getState().puzzle.problem.symbols).toEqual(after);
});

it('keeps the symbol properties and other targets on a cell/vertex collision', () => {
  const { store, down, move, up } = setup();
  const board = JSON.stringify(fixture, (_, v) => v === 'crossing|center' ? 'room/d' : v);
  let id = '';
  act(() => {
    expect(store.getState().importPuzzle(board)).toBe(true);
    const state = store.getState();
    state.setActiveLayer('problem');
    state.setTool('symbol-arrow_N', 'symbol');
    state.setToolSettings({ color: '#999999', symbolGridPoints: ['cell'], symbolSize: 0.4 });
    const symbol = {
      symbolType: 'arrow_N', cellId: 'room/d', color: '#aabbcc', fillColor: '#ccbb33',
      rotation: 180, size: 1.4, directions: [false, true], directionAngles: [90, 180],
    };
    state.addSymbol({ ...symbol, layer: 'problem', pointType: 'vertex' });
    state.addSymbol({ ...symbol, layer: 'answer', pointType: 'cell' });
    id = state.addSymbol({ ...symbol, layer: 'problem', pointType: 'cell' });
  });
  const before = store.getState().puzzle;
  const center = store.getState().topology!.cells.get('room/d')!.center;
  down(center.x, center.y);
  move(center.x + 35, center.y);
  up();
  const after = store.getState().puzzle;
  expect(after.problem.symbols).toEqual({
    ...before.problem.symbols, [id]: { ...before.problem.symbols[id], rotation: 90 },
  });
  expect(after.answer).toEqual(before.answer);
  act(() => store.getState().undo());
  expect(store.getState().puzzle).toEqual(before);
  act(() => store.getState().redo());
  expect(store.getState().puzzle).toEqual(after);
});

it('does not record an unchanged direction and still toggles on an ordinary click', () => {
  const { store, down, move, up } = setup();
  down(); move(); up();
  const before = store.getState().puzzle;
  store.getState().historyManager.clear();
  down(); move(); up();
  expect(store.getState().puzzle).toBe(before);
  expect(store.getState().historyManager.canUndo()).toBe(false);
  down(); up();
  expect(store.getState().puzzle.problem.symbols).toEqual({});
  act(() => store.getState().undo());
  expect(store.getState().puzzle).toEqual(before);
});

it('does not re-create an arrow deleted while its preview was open', () => {
  const { store, down, move, up } = setup();
  down(); move(); up();
  const [id] = Object.keys(store.getState().puzzle.problem.symbols);
  down(); move(80, 121);
  act(() => store.getState().removeSymbol(id));
  up();
  expect(store.getState().puzzle.problem.symbols).toEqual({});
  act(() => store.getState().undo());
  expect(store.getState().puzzle.problem.symbols[id]?.rotation).toBe(90);
});

it('ignores invalid, missing, read-only and unresolved rotation targets', () => {
  const { store, down, move, up } = setup();
  down(); move(); up();
  const [arrow] = Object.values(store.getState().puzzle.problem.symbols);
  let missing = '';
  act(() => {
    missing = store.getState().addSymbol({
      layer: 'problem', cellId: 'cell-900-900', pointType: 'cell', symbolType: 'arrow_N',
      size: 'medium', rotation: 0, color: '#330044',
    });
  });
  const before = store.getState().puzzle;
  store.getState().historyManager.clear();
  act(() => {
    store.getState().rotateSymbol('not-present', 45);
    store.getState().rotateSymbol(missing, 45);
    store.getState().rotateSymbol(arrow.id, Number.NaN);
    store.getState().rotateSymbol(arrow.id, Infinity);
    store.getState().setActiveLayer('answer');
    store.getState().rotateSymbol(arrow.id, 45);
    store.setState({ isPlayerMode: true, activeLayer: 'problem' });
    store.getState().rotateSymbol(arrow.id, 45);
  });
  expect(store.getState().puzzle).toBe(before);
  expect(store.getState().historyManager.canUndo()).toBe(false);
});
