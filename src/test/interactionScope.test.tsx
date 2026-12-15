import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { MouseEvent, PointerEvent, ReactNode } from 'react';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { useCanvasInteraction } from '../hooks/useCanvasInteraction';

afterEach(cleanup);

function setup() {
  const store = createPuzzleStore().useStore;
  store.getState().setActiveLayer('problem');
  store.getState().setTool('line-normal', 'line');
  store.getState().setToolSettings({ lineDirections: ['straight'], lineGridPoints: ['cell'] });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const svgRef = { current: svg };
  const wrapper = ({ children }: { children: ReactNode }) =>
    <PuzzleStoreProvider store={store}>{children}</PuzzleStoreProvider>;
  const view = renderHook(() => useCanvasInteraction({ svgRef }), { wrapper });
  const event = (x: number) => ({
    clientX: x, clientY: 80, button: 0,
    shiftKey: false, ctrlKey: false, metaKey: false, altKey: false,
    preventDefault() {},
  }) as MouseEvent;
  const down = () => act(() => view.result.current.handleMouseDown(event(80)));
  const up = () => act(() => view.result.current.handleMouseUp(event(160)));
  return { ...view, store, down, up, svg };
}

it.each(['layer', 'document', 'mode', 'tool'] as const)('does not finish an abandoned line after a %s round trip', change => {
  const { result, store, down, up } = setup();
  const saved = store.getState().exportPuzzle();
  down();
  expect(store.getState().historyManager.isInGroup()).toBe(true);
  act(() => {
    const state = store.getState();
    if (change === 'layer') {
      state.setActiveLayer('answer');
      state.setActiveLayer('problem');
    } else if (change === 'document') {
      expect(state.importPuzzle(saved)).toBe(true);
    } else if (change === 'mode') {
      expect(state.setUseTopology(false)).toEqual({ ok: true });
      expect(state.setUseTopology(true)).toEqual({ ok: true });
    } else {
      state.setTool('surface-fill', 'surface');
      state.setTool('line-normal', 'line');
    }
  });
  expect(store.getState().canvas.isDrawing).toBe(false);
  expect(store.getState().historyManager.isInGroup()).toBe(false);
  expect(result.current.lineStartPoint).toBeNull();
  up();
  expect(store.getState().puzzle.problem.lines).toEqual({});
  expect(store.getState().puzzle.answer.lines).toEqual({});
});

it('releases pointer capture when the selected layer changes and immediately changes back', () => {
  const { result, store, svg } = setup();
  act(() => store.getState().setTool('select', 'select'));
  svg.setPointerCapture = vi.fn();
  svg.hasPointerCapture = () => true;
  svg.releasePointerCapture = vi.fn();
  const event = { clientX: 80, clientY: 80, currentTarget: svg, pointerId: 7, button: 0,
    preventDefault() {} } as unknown as PointerEvent;
  act(() => result.current.handleSelectionPointerDown(event));
  expect(result.current.isSelecting).toBe(true);
  act(() => {
    store.getState().setActiveLayer('answer');
    store.getState().setActiveLayer('problem');
  });
  expect(svg.releasePointerCapture).toHaveBeenCalledExactlyOnceWith(7);
  expect(result.current.isSelecting).toBe(false);
  act(() => result.current.handleSelectionPointerUp(event));
  expect(store.getState().annotationSelection).toBeNull();
});

it('does not take ownership of a surrounding history group', () => {
  const { store, down, up } = setup();
  const group = store.getState().startHistoryGroup();
  down();
  up();
  expect(store.getState().historyManager.getState().groupId).toBe(group);
  store.getState().endHistoryGroup();
});

it('ends its own group on unmount', () => {
  const { store, down, unmount } = setup();
  down();
  unmount();
  expect(store.getState().historyManager.isInGroup()).toBe(false);
  expect(store.getState().canvas.isDrawing).toBe(false);
});
