import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { PointerEvent, ReactNode } from 'react';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { useCanvasInputRouter } from '../hooks/useCanvasInputRouter';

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
  const down = () => act(() => result.current.handlePointerDown(event(80, 80, 'pointerdown')));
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
