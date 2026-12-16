import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { anchoredZoom } from '../hooks/useViewportZoom';
import { useZoomPan } from '../hooks/useZoomPan';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { getBoardLayout } from '../utils/boardLayout';

it('anchors at the clamped scale and preserves a panned position', () => {
  const view = { zoom: 3, panX: 15, panY: -41 };
  const q = anchoredZoom(view, 2, 101, 222);
  expect(q.zoom).toBe(5);
  expect((101 - q.panX) / q.zoom).toBeCloseTo((101 - view.panX) / 3);
  expect((222 - q.panY) / q.zoom).toBeCloseTo((222 - view.panY) / 3);
  expect(anchoredZoom(q, 1.2, 80, 20)).toBe(q);
  const r = anchoredZoom(q, 0.001, 101, 222);
  expect(r.zoom).toBe(0.1);
  expect((222 - r.panY) / r.zoom).toBeCloseTo((222 - view.panY) / 3);
  expect(anchoredZoom(r, NaN, 0, 0)).toBe(r);
});

function setup() {
  const store = createPuzzleStore().useStore;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const bounds = vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue(new DOMRect(44, 65, 320, 260));
  const svgRef = { current: svg };
  const hooks = renderHook(() => {
    useKeyboardShortcuts();
    return useZoomPan({ svgRef });
  }, { wrapper: ({ children }) => <PuzzleStoreProvider store={store}>{children}</PuzzleStoreProvider> });
  return { store, bounds, ...hooks };
}

it('applies a shortcut once, leaves form controls alone and centers a reset in the resized viewport', () => {
  const { store, bounds } = setup();
  const state = store.getState();
  const press = (key: string, target: EventTarget = window) =>
    act(() => { target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ctrlKey: true, cancelable: true })); });
  const changed = vi.fn();
  const stop = store.subscribe(changed);
  const input = document.createElement('input');
  document.body.appendChild(input);
  try { press('+', input); } finally { input.remove(); }
  expect(changed).not.toHaveBeenCalled();
  press('=');
  expect(changed).toHaveBeenCalledTimes(1);
  expect(store.getState().canvas).toMatchObject({ zoom: 1.2, panX: -32, panY: -26 });
  bounds.mockReturnValue(new DOMRect(0, 0, 775, 445));
  press('0');
  const { width, height } = getBoardLayout(state.grid, state.topology, state.useTopology);
  expect(store.getState().canvas).toMatchObject({ zoom: 1, panX: (775 - width) / 2, panY: (445 - height) / 2 });
  press('0');
  expect(changed).toHaveBeenCalledTimes(2);
  stop();
});

it('keeps the pointer fixed on wheel zoom and pans independently when the modifier is released', () => {
  const { result, store } = setup();
  const wheel = (ctrlKey: boolean) => act(() => result.current.handleWheel({
    ctrlKey, deltaX: 13, deltaY: -10, clientX: 64, clientY: 105, preventDefault: vi.fn(),
  } as unknown as React.WheelEvent));
  wheel(true);
  const { zoom, panX, panY } = store.getState().canvas;
  expect(zoom).toBeCloseTo(1.1);
  expect((20 - panX) / zoom).toBeCloseTo(20);
  expect((40 - panY) / zoom).toBeCloseTo(40);
  wheel(false);
  expect(store.getState().canvas).toMatchObject({ zoom, panX: panX - 13, panY: panY + 10 });
});
