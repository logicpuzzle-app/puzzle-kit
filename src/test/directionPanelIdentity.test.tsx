import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import '../i18n';
import type { SymbolElement } from '../types';
import { DirectionPanel } from '../components/panels/DirectionPanel';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import fixture from '../../e2e/fixtures/split-board.json';

afterEach(cleanup);

const arrow = {
  layer: 'problem', cellId: 'room/a', pointType: 'cell', symbolType: 'arrow_N',
  rotation: 90, color: '#773311', fillColor: '#aacc33', size: 1.4, objectKey: 'arrow_N',
} as const;
const fan = {
  ...arrow, symbolType: 'arrow_cross', objectKey: 'external-slot',
  directions: [true, false, true, false], directionAngles: [5, 95, 185, 275],
};

function setup(marks: Omit<SymbolElement, 'id'>[], target = 'room/a', multi = false) {
  const store = createPuzzleStore().useStore;
  // The cell, one vertex and one edge have the same ID in different scopes.
  const file = JSON.stringify(fixture, (_, value) =>
    value === 'crossing|center' || value === 'border@1' ? 'room/a' : value);
  expect(store.getState().importPuzzle(file)).toBe(true);
  const state = store.getState();
  state.setActiveLayer('problem');
  state.setTool(multi ? 'symbol-arrow_eight' : 'symbol-arrow_N', 'symbol');
  state.setToolSettings({ color: '#112233', symbolSize: 'small' });
  state.setCursorCell(target);
  const ids = marks.map(mark => state.addSymbol(mark));
  state.historyManager.clear();
  const view = render(<StrictMode><PuzzleStoreProvider store={store}><DirectionPanel /></PuzzleStoreProvider></StrictMode>);
  const symbols = () => store.getState().puzzle.problem.symbols;
  const recolor = () => act(() => store.getState().setToolSettings({ color: '#ff0000' }));
  const rotate = () => fireEvent.click(view.getByTitle(/Rotate clockwise/));
  const button = (text: string) => fireEvent.click(view.getByText(text, { exact: true }));
  const checkHistory = (before: ReturnType<typeof symbols>, after: ReturnType<typeof symbols>) => {
    act(() => store.getState().undo());
    expect(symbols()).toEqual(before);
    expect(store.getState().historyManager.canUndo()).toBe(false);
    act(() => store.getState().redo());
    expect(symbols()).toEqual(after);
  };
  const pick = (name: string) => fireEvent.click(view.getByTitle(new RegExp('^' + name + ':')));
  return { store, ids, symbols, recolor, rotate, button, pick, checkHistory };
}

it.each(['color', 'rotation', 'shape'])('edits just the cell arrow and preserves its record on %s', change => {
  const { store, ids, symbols, recolor, rotate, checkHistory } = setup([
    { ...arrow, pointType: 'vertex', rotation: 225 },
    { ...arrow, pointType: 'edge', rotation: 135 },
    { ...arrow, layer: 'answer' },
    arrow,
  ]);
  const before = symbols();
  const answer = store.getState().puzzle.answer;
  const id = ids[3];
  expect(store.getState().toolSettings.symbolRotation).toBe(90);
  if (change === 'color') recolor();
  if (change === 'rotation') rotate();
  if (change === 'shape') act(() => store.getState().setTool('symbol-arrow_B', 'symbol'));
  const patch = change === 'color' ? { color: '#ff0000' }
    : change === 'rotation' ? { rotation: 135 } : { symbolType: 'arrow_B', objectKey: 'arrow_B' };
  const expected = { ...before, [id]: { ...before[id], ...patch } };
  expect(symbols()).toEqual(expected);
  expect(store.getState().puzzle.answer).toEqual(answer);
  checkHistory(before, expected);
});

it('does not create a record or lose metadata after one color undo', () => {
  const { ids: [id], symbols, recolor, checkHistory } = setup([{ ...arrow, objectKey: 'imported-slot' }]);
  const before = symbols();
  recolor();
  const after = { [id]: { ...before[id], color: '#ff0000' } };
  expect(symbols()).toEqual(after);
  checkHistory(before, after);
});

it('keeps direction editing active for a triangle chosen in the direction panel', () => {
  const { store, symbols, ids: [id], pick, checkHistory } = setup([{ ...arrow, objectKey: 'external-slot' }]);
  const before = symbols();
  pick('triangle');
  const after = { [id]: { ...before[id], symbolType: 'triangle' } };
  expect(store.getState().toolSettings.symbolSubMode).toBe('direction');
  expect(symbols()).toEqual(after);
  checkHistory(before, after);
});

it('a mode switch alone leaves a multi-direction shape alone and a shape edit keeps all attributes', () => {
  const { symbols, ids: [id], button, pick, checkHistory } = setup([fan]);
  const before = symbols();
  button('Multi');
  expect(symbols()).toBe(before);
  pick('arrow_fourtip');
  const after = { [id]: { ...before[id], symbolType: 'arrow_fourtip' } };
  expect(symbols()).toEqual(after);
  checkHistory(before, after);
});

it('keeps an imported arrow shape and custom angles when recolored in multi mode', () => {
  const { ids: [id], symbols, recolor, checkHistory } = setup([fan], 'room/a', true);
  const before = symbols();
  recolor();
  const after = { [id]: { ...before[id], color: '#ff0000' } };
  expect(symbols()).toEqual(after);
  checkHistory(before, after);
});

it('a color change does not create a single arrow over a multi-direction symbol', () => {
  const { symbols, recolor, store } = setup([fan]);
  const before = symbols();
  recolor();
  expect(symbols()).toBe(before);
  expect(store.getState().historyManager.canUndo()).toBe(false);
});

it.each(['missing', 'ambiguous point', 'duplicate', 'disabled', 'player'])('ignores the %s cursor target', reason => {
  const cellId = reason === 'missing' ? 'cell-0-0' : 'room/a';
  const marks: Omit<SymbolElement, 'id'>[] = [{ ...arrow, cellId, pointType: reason === 'ambiguous point' ? undefined : 'cell' }];
  if (reason === 'duplicate') marks.push({ ...arrow, objectKey: 'other-slot' });
  const { store, symbols, recolor, rotate } = setup(marks, cellId);
  if (reason === 'disabled') act(() => store.setState({ grid: { ...store.getState().grid, disabledCells: [cellId] } }));
  if (reason === 'player') act(() => store.setState({ isPlayerMode: true, activeLayer: 'problem' }));
  const before = symbols();
  recolor();
  rotate();
  expect(symbols()).toBe(before);
  expect(store.getState().historyManager.canUndo()).toBe(false);
});

it('places a typed cell arrow only on an explicit direction action', () => {
  const { store, symbols, recolor, rotate, checkHistory } = setup([{ ...arrow, pointType: 'vertex' }]);
  const before = symbols();
  recolor();
  expect(symbols()).toBe(before);
  rotate();
  const after = symbols();
  expect(Object.values(after)).toHaveLength(2);
  expect(Object.values(after)).toEqual(expect.arrayContaining([expect.objectContaining({
    cellId: 'room/a', pointType: 'cell', color: '#ff0000', rotation: 45, objectKey: 'arrow_N',
  })]));
  expect(store.getState().puzzle.answer.symbols).toEqual({});
  checkHistory(before, after);
});

it('edits multi-direction selections in place, with correct vertex and edge angles', () => {
  const { store, symbols, button, ids: [id], checkHistory } = setup([fan], 'room/a', true);
  const before = symbols();
  button('Vertices');
  const vertices = symbols();
  expect(vertices[id]).toMatchObject({ ...before[id], directions: expect.any(Array), directionAngles: expect.any(Array) });
  const active = () => symbols()[id].directionAngles!.filter((_, i) => symbols()[id].directions![i]);
  expect(active().map(angle => angle % 90)).toEqual([45, 45, 45, 45]);
  checkHistory(before, vertices);
  store.getState().historyManager.clear();
  button('Edges');
  expect(active().map(angle => angle % 90)).toEqual([0, 0, 0, 0]);
  const edges = symbols();
  store.getState().historyManager.clear();
  button('Edges');
  expect(store.getState().historyManager.canUndo()).toBe(false);
  button('None');
  expect(symbols()).toEqual({});
  checkHistory(edges, {});
});

it('does not apply a previous color selection to an incoming document or cursor', () => {
  const { store, symbols } = setup([arrow, { ...arrow, cellId: 'room/b' }]);
  const before = symbols();
  act(() => {
    store.getState().setCursorCell('room/b');
    store.getState().setToolSettings({ color: '#123123' });
  });
  expect(symbols()).toEqual(before);
  act(() => {
    const saved = store.getState().exportPuzzle();
    expect(store.getState().importPuzzle(saved)).toBe(true);
    store.getState().setCursorCell('room/b');
    store.getState().setTool('symbol-arrow_N', 'symbol');
    store.getState().setToolSettings({ color: '#445500' });
  });
  expect(symbols()).toEqual(before);
});
