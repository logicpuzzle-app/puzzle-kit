import { act, cleanup, renderHook } from '@testing-library/react';
import type { MouseEvent, ReactNode } from 'react';
import { afterEach, expect, it } from 'vitest';
import { useCanvasInteraction } from '../hooks/useCanvasInteraction';
import { usePaintModes } from '../hooks/paint/usePaintModes';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';

afterEach(cleanup);

function paint() {
  const store = createPuzzleStore().useStore;
  const state = store.getState();
  state.setCurrentSchemaId('paint');
  state.setPlayerMode(true);
  state.setConstraintSubCategory('play');
  const svgRef = { current: document.createElementNS('http://www.w3.org/2000/svg', 'svg') };
  const wrapper = ({ children }: { children: ReactNode }) =>
    <PuzzleStoreProvider store={store}>{children}</PuzzleStoreProvider>;
  const { result } = renderHook(() => ({
    paint: usePaintModes(store()),
    canvas: useCanvasInteraction({ svgRef }),
  }), { wrapper });
  act(() => result.current.paint.handleCategorySelect('freehand'));
  const event = (clientX: number, type: string) =>
    ({ clientX, clientY: 123, type, button: 0, preventDefault() {} }) as MouseEvent;
  return {
    store,
    lines: () => Object.values(store.getState().puzzle.answer.lines),
    down: (x: number) => act(() => result.current.canvas.handleMouseDown(event(x, 'pointerdown'))),
    move: (x: number) => act(() => result.current.canvas.handleMouseMove(event(x, 'pointermove'))),
    up: (x: number, type = 'pointerup') => act(() => result.current.canvas.handleMouseUp(event(x, type))),
  };
}

it('keeps the last short interval without adding a dot or repeating the release', () => {
  const { lines, down, move, up, store } = paint();
  down(91); move(93); up(93);
  expect(lines()).toEqual([]);
  down(91); move(96); move(98); up(98);
  const stroke = lines();
  expect(stroke).toHaveLength(2);
  expect(stroke[0].strokeId).toBeTruthy();
  expect(stroke[1].strokeId).toBe(stroke[0].strokeId);
  expect(stroke.map(l => [l.isFree, l.fromX, l.toX])).toEqual([[true, 91, 96], [true, 96, 98]]);
  down(126); move(136); up(136);
  expect(lines()).toHaveLength(3);
  expect(lines()[2].strokeId).not.toBe(stroke[0].strokeId);
  act(() => store.getState().undo());
  expect(lines()).toEqual(stroke);
  act(() => store.getState().undo());
  expect(lines()).toEqual([]);
  act(() => store.getState().redo());
  expect(lines()).toEqual(stroke);
});

it('does not extend a cancelled stroke to the browser cancellation position', () => {
  const { lines, down, move, up, store } = paint();
  down(91); move(151); up(0, 'pointercancel');
  expect(lines()).toHaveLength(1);
  expect(lines()[0].toX).toBe(151);
  expect(store.getState().historyManager.isInGroup()).toBe(false);
  down(173); move(245); up(245);
  expect(lines()).toHaveLength(2);
  expect(lines()[1].fromX).toBe(173);
});
