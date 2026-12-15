import { act, cleanup, renderHook } from '@testing-library/react';
import type { PointerEvent, ReactNode } from 'react';
import { afterEach, expect, it } from 'vitest';
import type { Point, SymbolElement } from '../types';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { useCanvasInputRouter } from '../hooks/useCanvasInputRouter';
import fixture from '../../e2e/fixtures/split-board.json';

afterEach(cleanup);

function setup(edgeName = 'room/a', first = 'border@1', schema = 'simpleloop') {
  const store = createPuzzleStore().useStore;
  // Relabel the chosen edge and its incidences. The cell called room/a stays put.
  const board = JSON.stringify(fixture, (_, value) => value === first ? edgeName : value);
  expect(store.getState().importPuzzle(board)).toBe(true);
  store.getState().setCurrentSchemaId(schema);
  store.getState().setActiveLayer('answer');
  store.getState().setInputMode('auto');
  expect(store.getState().showConstraintLayer).toBe(true);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setPointerCapture = () => {};
  svg.hasPointerCapture = () => false;
  const wrapper = ({ children }: { children: ReactNode }) => <PuzzleStoreProvider store={store}>{children}</PuzzleStoreProvider>;
  const { result } = renderHook(() => useCanvasInputRouter({ svgRef: { current: svg } }), { wrapper });
  const event = ({ x, y }: Point, type: string) => ({
    clientX: x, clientY: y, pointerType: 'mouse', pointerId: 1, button: 2, buttons: type === 'pointerup' ? 0 : 2,
    type, currentTarget: svg, preventDefault() {}, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false,
  }) as unknown as PointerEvent;
  const draw = (drag = false, finish = 'pointerup') => {
    const edges = store.getState().topology!.edges;
    const start = edges.get(edgeName)!.midpoint;
    const end = drag ? edges.get('border@2')!.midpoint : start;
    act(() => result.current.handlePointerDown(event(start, 'pointerdown')));
    if (drag) {
      act(() => result.current.handlePointerMove(event(edges.get('border@7')!.midpoint, 'pointermove')));
      act(() => result.current.handlePointerMove(event(end, 'pointermove')));
    }
    if (finish) act(() => result.current.handlePointerUp(event(end, finish)));
  };
  const mark = (options: Partial<Omit<SymbolElement, 'id'>>) => {
    act(() => {
      store.getState().addSymbol({
        layer: 'answer', cellId: edgeName, pointType: 'edge', symbolType: 'cross',
        size: 'medium', rotation: 0, color: '#330044', ...options,
      });
    });
  };
  const answer = () => Object.values(store.getState().puzzle.answer.symbols);
  return { draw, mark, answer, store };
}

it.each([
  ['cell', 'room/a', 'border@1'],
  ['vertex', 'crossing|center', 'border@1'],
  ['cell', 'room/a', 'border@6'],
] as const)('a %s cross named %s does not switch a drag at %s to removal', (pointType, name, first) => {
  const { draw, mark, answer } = setup(name, first);
  mark({ pointType });
  const [original] = answer();
  draw(true);
  expect(answer()).toEqual([
    original,
    expect.objectContaining({ cellId: name, pointType: 'edge', symbolType: 'cross' }),
    expect.objectContaining({ cellId: 'border@7', pointType: 'edge', symbolType: 'cross' }),
    expect.objectContaining({ cellId: 'border@2', pointType: 'edge', symbolType: 'cross' }),
  ]);
  draw(true);
  expect(answer()).toEqual([original]);
});

it.each([
  { pointType: undefined },
  { objectKey: 'distinct-slot' },
  { pointType: 'vertex' as const },
])('keeps an ambiguous, unrelated or unresolved record %j during a toggle and history replay', options => {
  const { draw, mark, store, answer } = setup();
  mark(options);
  const before = answer();
  draw();
  const after = answer();
  expect(after).toEqual([...before, expect.objectContaining({ cellId: 'room/a', pointType: 'edge', objectKey: 'cross' })]);
  act(() => store.getState().undo());
  expect(answer()).toEqual(before);
  act(() => store.getState().redo());
  expect(answer()).toEqual(after);
  draw();
  expect(answer()).toEqual(before);
});

it('ignores marks in the other layer and missing coordinate-like keys', () => {
  const { draw, mark, store, answer } = setup('opaque-edited');
  mark({ layer: 'problem' });
  mark({ cellId: 'edge-h-0-0' });
  const problem = store.getState().puzzle.problem;
  const before = answer();
  draw();
  expect(answer()).toEqual([...before, expect.objectContaining({ pointType: 'edge', cellId: 'opaque-edited' })]);
  expect(store.getState().puzzle.problem).toBe(problem);
  draw();
  expect(answer()).toEqual(before);
});

it.each(['simpleloop', 'slither'])('%s keeps a whole drag in one history group without drawing lines', schema => {
  const { draw, answer, store } = setup('another-edge', 'border@1', schema);
  const before = store.getState().puzzle;
  draw(true);
  const after = store.getState().puzzle;
  expect(answer().map(s => s.cellId)).toEqual(['another-edge', 'border@7', 'border@2']);
  expect(after.answer.lines).toEqual(before.answer.lines);
  expect(store.getState().historyManager.isInGroup()).toBe(false);
  act(() => store.getState().undo());
  expect(store.getState().puzzle).toEqual(before);
  act(() => store.getState().redo());
  expect(store.getState().puzzle).toEqual(after);
  draw(true);
  expect(answer()).toEqual([]);
  act(() => store.getState().undo());
  expect(store.getState().puzzle).toEqual(after);
});

it.each(['pointercancel', 'layer switch'])('closes the cross gesture on %s', event => {
  const { draw, store } = setup();
  draw(true, event === 'pointercancel' ? event : '');
  if (event === 'layer switch') act(() => store.getState().setActiveLayer('problem'));
  expect(store.getState().historyManager.isInGroup()).toBe(false);
  act(() => store.getState().undo());
  expect(store.getState().puzzle.answer.symbols).toEqual({});
});

it('leaves an outer history group open and preserves its identity', () => {
  const { draw, store } = setup();
  const manager = store.getState().historyManager;
  const outer = manager.startGroup();
  draw(true);
  expect(manager.isInGroup()).toBe(true);
  manager.endGroup(outer);
  expect(manager.isInGroup()).toBe(false);
});

it('removes an existing cross on a uniquely resolved edge', () => {
  const { draw, mark, answer } = setup('opaque-edited');
  mark({});
  draw();
  expect(answer()).toEqual([]);
});
