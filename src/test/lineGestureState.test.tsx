import { useState, type PointerEvent, type ReactNode } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { useCanvasInteraction } from '../hooks/useCanvasInteraction';
import { useLineToolHandler } from '../hooks/tool-handlers/useLineToolHandler';
import { usePathBuilder } from '../hooks/tool-handlers/usePathBuilder';
import type { Point } from '../types';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function setup() {
  const store = createPuzzleStore().useStore;
  store.getState().setActiveLayer('problem');
  store.getState().setTool('line-normal', 'line');
  store.getState().setToolSettings({ lineDirections: ['orthogonal'], lineGridPoints: ['cell'] });
  const wrapper = ({ children }: { children: ReactNode }) => <PuzzleStoreProvider store={store}>{children}</PuzzleStoreProvider>;
  return { store, wrapper };
}

function tool() {
  const { store, wrapper } = setup();
  const { result } = renderHook(() => {
    const [drawStartPoint, setDrawStartPoint] = useState<string | null>(null);
    const [drawStartPosition, setDrawStartPosition] = useState<Point | null>(null);
    const [currentStrokeId, setCurrentStrokeId] = useState<string | null>(null);
    return useLineToolHandler({ drawStartPoint, setDrawStartPoint, drawStartPosition, setDrawStartPosition, currentStrokeId, setCurrentStrokeId });
  }, { wrapper });
  return { store, result };
}

it('continues from the last accepted cell even when multiple samples arrive before a render', () => {
  const { store, result } = tool();
  act(() => {
    result.current.handleLineTool({ x: 80, y: 80 }, true);
    result.current.handleLineTool({ x: 120, y: 80 }, false);
    result.current.handleLineTool({ x: 120, y: 120 }, false);
    result.current.finalizeLineSelection();
  });
  const lines = Object.values(store.getState().puzzle.problem.lines);
  expect(lines).toHaveLength(2);
  expect(lines[0].to).toBe(lines[1].from);
  expect(store.getState().highlightedLineIds).toEqual(lines.map(line => line.id));
  expect(store.getState().drawingLineIds).toEqual([]);
});

it('does not reuse a cached start after leaving and reentering the same layer in one turn', () => {
  const { store, result } = tool();
  act(() => result.current.handleLineTool({ x: 80, y: 80 }, true));
  act(() => {
    store.getState().setActiveLayer('answer');
    store.getState().setActiveLayer('problem');
  });
  act(() => result.current.handleLineTool({ x: 120, y: 80 }, false));
  expect(store.getState().puzzle.problem.lines).toEqual({});
});

it('retains intermediate freehand samples and keeps same-millisecond strokes separate', () => {
  const { store, result } = tool();
  vi.spyOn(Date, 'now').mockReturnValue(123);
  act(() => store.getState().setToolSettings({ lineDirections: ['freehand'] }));
  for (const y of [81, 102]) {
    act(() => {
      result.current.handleLineTool({ x: 83, y }, true);
      result.current.handleLineTool({ x: 98, y: y + 7 }, false);
      result.current.handleLineTool({ x: 112, y }, false);
      result.current.finalizeLineSelection();
    });
  }
  const lines = Object.values(store.getState().puzzle.problem.lines);
  expect(lines).toHaveLength(4);
  expect(lines[1]).toMatchObject({ isFree: true, fromX: 98, fromY: 88, toX: 112, toY: 81 });
  expect(lines[0].strokeId).toBe(lines[1].strokeId);
  expect(lines[0].strokeId).not.toBe(lines[2].strokeId);
});

it('finishes each touch drag without borrowing preview lines from the previous stroke', () => {
  const { store, wrapper } = setup();
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setPointerCapture = vi.fn();
  svg.hasPointerCapture = () => false;
  const svgRef = { current: svg };
  const { result } = renderHook(() => useCanvasInteraction({ svgRef }), { wrapper });
  for (const y of [80, 120]) {
    const event = (clientX: number, type: string) => ({
      clientX, clientY: y, button: 0, pointerId: 1, pointerType: 'touch', type, currentTarget: svg, preventDefault() {},
    }) as unknown as PointerEvent;
    act(() => result.current.handlePointerDown(event(80, 'pointerdown')));
    act(() => result.current.handlePointerMove(event(120, 'pointermove')));
    expect(store.getState().drawingLineIds).toHaveLength(1);
    const current = store.getState().drawingLineIds;
    act(() => result.current.handlePointerUp(event(120, 'pointerup')));
    expect(store.getState().drawingLineIds).toEqual([]);
    expect(store.getState().highlightedLineIds).toEqual(current);
  }
  expect(Object.keys(store.getState().puzzle.problem.lines)).toHaveLength(2);
  act(() => store.getState().undo());
  expect(Object.keys(store.getState().puzzle.problem.lines)).toHaveLength(1);
});

it('forgets a path when its source board changes, and rejects missing topology', () => {
  const { store } = setup();
  const grid = store.getState().grid;
  const { result, rerender } = renderHook(({ board, topology }) => usePathBuilder(
    { enforceAdjacency: true, minCells: 2 }, topology, null, board
  ), { initialProps: { board: grid, topology: false } });
  act(() => result.current[1].startPath('cell-0-0'));
  rerender({ board: { ...grid }, topology: false });
  expect(result.current[0].isBuilding).toBe(false);
  rerender({ board: grid, topology: true });
  act(() => result.current[1].startPath('cell-0-0'));
  let completed: string[] = [];
  act(() => { completed = result.current[1].finalizePath('cell-0-1'); });
  expect(completed).toEqual([]);
});
