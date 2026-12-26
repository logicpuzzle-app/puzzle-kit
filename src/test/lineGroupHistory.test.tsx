import { act, cleanup, fireEvent, render, renderHook } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { MouseEvent, ReactNode } from 'react';
import { ToolPropertiesPanel } from '../components/panels/properties/ToolPropertiesPanel';
import { useCanvasInteraction } from '../hooks/useCanvasInteraction';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { ActionExecutor, type PuzzleStateSlice } from '../store/actionExecutor';
import { reverseAction, type PuzzleAction } from '../store/actions';
import type { PuzzleState } from '../types';

afterEach(cleanup);

function setup(count = 3) {
  const store = createPuzzleStore().useStore;
  const state = store.getState();
  state.setActiveLayer('problem');
  state.setTool('line-normal', 'line');
  state.setToolSettings({ lineGridPoints: ['cell'], lineDirections: ['orthogonal'], lineDirected: 'endpoint' });
  const cells = [...state.topology!.cells.values()].filter(c => c.index?.[0] === 1)
    .sort((a, b) => a.center.x - b.center.x);
  const ids = cells.slice(0, count).map((cell, index) => state.addLine({
    layer: 'problem', from: cell.id, to: cells[index + 1].id, fromType: 'cell', toType: 'cell',
    lineTarget: 'cell', color: '#112233', style: 'solid', thickness: 'normal',
    directed: 'endpoint', arrowDirection: index % 2 ? 'backward' : 'forward',
  }));
  expect(ids).toHaveLength(count);
  state.historyManager.clear();
  return { store, ids };
}

function replay(store: ReturnType<typeof setup>['store'], before: PuzzleState, action: PuzzleAction, after: PuzzleState) {
  const executor = new ActionExecutor();
  let state: PuzzleStateSlice = { ...store.getState(), puzzle: before, activeLayer: 'answer' };
  executor.setMutator(run => run(update => { state = { ...state, ...update(state) }; }));
  executor.executeWithoutHistory(action);
  expect(state.puzzle).toEqual(after);
  executor.executeWithoutHistory(reverseAction(action));
  expect(state.puzzle).toEqual(before);
}

it('undoes an automatic arrow group with its original mouse stroke, and keeps a clean native round trip', () => {
  const { store } = setup(0);
  const svgRef = { current: document.createElementNS('http://www.w3.org/2000/svg', 'svg') };
  const wrapper = ({ children }: { children: ReactNode }) =>
    <PuzzleStoreProvider store={store}>{children}</PuzzleStoreProvider>;
  const { result } = renderHook(() => useCanvasInteraction({ svgRef }), { wrapper });
  const event = (clientX: number) => ({ clientX, clientY: 80, button: 0, preventDefault() {} }) as MouseEvent;
  const before = store.getState().puzzle;
  act(() => result.current.handleMouseDown(event(80)));
  act(() => result.current.handleMouseMove(event(200)));
  act(() => result.current.handleMouseUp(event(200)));
  const after = store.getState().puzzle;
  expect(Object.keys(after.problem.lines)).toHaveLength(3);
  expect(Object.keys(after.problem.lineGroups ?? {})).toHaveLength(1);
  act(() => store.getState().undo());
  expect(store.getState().puzzle).toEqual(before);
  expect(store.getState().canUndo()).toBe(false);
  const restored = createPuzzleStore().useStore;
  expect(restored.getState().importPuzzle(store.getState().exportPuzzle())).toBe(true);
  expect(Object.keys(restored.getState().puzzle.problem.lineGroups ?? {})).toHaveLength(0);
  act(() => store.getState().redo());
  expect(store.getState().puzzle).toEqual(after);
});

it.each(['add', 'extend', 'trim', 'remove', 'delete', 'split', 'style', 'connect', 'collinear'] as const)(
  'replays %s and its inverse only on the original layer through both history paths', op => {
    const { store, ids } = setup(5);
    const initial = store.getState();
    const answerLines = Object.fromEntries(ids.map(id => [id, { ...initial.puzzle.problem.lines[id], layer: 'answer' as const }]));
    store.setState({ puzzle: { ...initial.puzzle, answer: { ...initial.puzzle.answer, lines: answerLines } } });
    const id = ['add', 'connect', 'collinear'].includes(op) ? '' : initial.addLineGroup(
      op === 'extend' ? ids.slice(0, 2) : ids, 'arrow');
    initial.historyManager.clear();
    const before = store.getState().puzzle;
    switch (op) {
      case 'add': initial.addLineGroup(ids, 'arrow'); break;
      case 'extend': initial.addLinesToGroup(id, ids); break;
      case 'trim': initial.removeLinesFromGroup(id, ids.slice(0, 2)); break;
      case 'remove': initial.removeLineGroup(id); break;
      case 'delete': initial.removeLine(ids[0]); break;
      case 'split': initial.splitLineGroup(id, ids[2]); break;
      case 'style': initial.updateLine(ids[0], { style: 'dashed' }); break;
      case 'connect': initial.groupSelectedLinesByConnectivity(ids); break;
      case 'collinear': initial.groupSelectedLinesByCollinearity(ids); break;
    }
    const after = store.getState().puzzle;
    expect(after).not.toEqual(before);
    for (const g of Object.values(after.problem.lineGroups ?? {})) {
      expect(g.lineIds.every(key => Object.hasOwn(after.problem.lines, key))).toBe(true);
    }
    expect(initial.historyManager.getState().entries).toHaveLength(1);
    replay(store, before, initial.historyManager.getState().entries[0].action, after);
    store.getState().setActiveLayer('answer');
    store.getState().undo();
    expect(store.getState().puzzle).toEqual(before);
    store.getState().redo();
    expect(store.getState().puzzle).toEqual(after);
    expect(store.getState().puzzle.answer.lines).toEqual(answerLines);
  }
);

it('dissolves a single-member group on deletion and ignores invalid or duplicate members', () => {
  const { store, ids } = setup(2);
  const state = store.getState();
  expect(state.addLineGroup([ids[0], 'missing'], 'arrow')).toBe('');
  expect(state.addLineGroup([ids[0], ids[0]], 'arrow')).toBe('');
  const id = state.addLineGroup(ids, 'arrow');
  state.historyManager.clear();
  state.addLinesToGroup(id, ['missing', ids[0]]);
  expect(state.canUndo()).toBe(false);
  const before = store.getState().puzzle;
  state.removeLine(ids[0]);
  expect(store.getState().puzzle.problem.lineGroups).toEqual({});
  state.undo();
  expect(store.getState().puzzle).toEqual(before);
});


it('reverses the entire selection with one click and keeps an outer history group open', () => {
  const { store, ids } = setup();
  const state = store.getState();
  state.addLineGroup(ids, 'arrow');
  state.setHighlightedLineIds(ids);
  state.historyManager.clear();
  const before = store.getState().puzzle;
  const panel = render(<PuzzleStoreProvider store={store}><ToolPropertiesPanel /></PuzzleStoreProvider>);
  const flip = panel.getByTitle(/reverse direction|方向を反転/i);
  fireEvent.click(flip);
  const after = store.getState().puzzle;
  for (const id of ids) {
    expect(after.problem.lines[id].arrowDirection).not.toBe(before.problem.lines[id].arrowDirection);
  }
  expect(state.historyManager.isInGroup()).toBe(false);
  act(() => state.undo());
  expect(store.getState().puzzle).toEqual(before);
  expect(state.canUndo()).toBe(false);
  act(() => state.redo());
  expect(store.getState().puzzle).toEqual(after);
  state.historyManager.startGroup();
  fireEvent.click(flip);
  expect(state.historyManager.isInGroup()).toBe(true);
  state.historyManager.endGroup();
});

it.each(['stale', 'other record', 'wrong layer', 'other edge'])('keeps surviving directions intact for a group with a %s reference', bad => {
  const { store, ids } = setup();
  const state = store.getState();
  const id = state.addLineGroup(ids, 'arrow');
  const { puzzle } = store.getState();
  const { lines } = puzzle.problem;
  const second = lines[ids[1]];
  const invalid = bad === 'stale' ? { from: 'cell-99-99' }
    : bad === 'other record' ? { id: ids[2] }
    : bad === 'wrong layer' ? { layer: 'answer' as const }
    : { edgeId: [...state.topology!.edges.values()].find(e => !e.adjacentCells.includes(second.from!))!.id };
  const data = { ...lines, [ids[1]]: { ...second, ...invalid }, [ids[2]]: { ...lines[ids[2]], arrowDirection: 'backward' as const } };
  const before = { ...puzzle, problem: { ...puzzle.problem, lines: data } };
  store.setState({ puzzle: before });
  state.historyManager.clear();
  expect(state.groupSelectedLinesByConnectivity(ids)).toEqual([]);
  expect(state.addLineGroup(ids, 'arrow')).toBe('');
  expect(state.splitLineGroup(id, ids[1])).toEqual({ group1: null, group2: null });
  state.normalizeLineGroup(id);
  expect(state.canUndo()).toBe(false);
  state.removeLineGroup(id);
  expect(store.getState().puzzle.problem.lines).toEqual(data);
  expect(store.getState().puzzle.problem.lineGroups).toEqual({});
  state.undo();
  expect(store.getState().puzzle).toEqual(before);
  state.redo();
  expect(store.getState().puzzle.problem.lines).toEqual(data);
});
