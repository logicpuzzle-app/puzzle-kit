import { createBatchAction } from '../store/actions';
import { applyActionToState } from '../store/slices/historySlice';
import { expect, it } from 'vitest';
import { createPuzzleStore } from '../store/puzzleStore';
import { findCellByIndex } from '../utils/topology/queries';
import { gridSlots } from '../utils/gridReferences';

function player(topology = false) {
  const store = createPuzzleStore().useStore;
  const s = store.getState();
  s.newPuzzle({ rows: 5, cols: 5 });
  if (!topology) expect(s.setUseTopology(false).ok).toBe(true);
  expect(store.getState().useTopology).toBe(topology);
  s.setActiveLayer('answer');
  s.historyManager.clear();
  const paint = (col: number, layer: 'problem' | 'answer' = 'answer') => {
    const state = store.getState();
    const cellId = state.useTopology ? findCellByIndex(state.topology!, 0, col)!.id : gridSlots(state.grid).cell(0, col);
    const id = s.addSurface({ layer, cellId, color: '#000000' });
    expect(id).toBeTruthy();
    return id;
  };
  const answer = () => new Set(Object.keys(store.getState().puzzle.answer.surfaces));
  return { store, s, paint, answer };
}

it('does not recover a rejected second trial through undo, redo or a new edit', () => {
  const { store, s, paint, answer } = player();
  const a = paint(2);
  s.enterTrial();
  const b = paint(3);
  s.enterTrial();
  const removed = paint(4);
  s.rejectCurrentTrial();
  expect(store.getState().trialStage).toBe(1);
  s.acceptTrial();
  expect(answer()).toEqual(new Set([a, b]));
  s.undo();
  expect(answer()).toEqual(new Set([a]));
  s.redo();
  expect(answer()).toEqual(new Set([a, b]));
  expect(s.canRedo()).toBe(false);
  expect(paint(4)).not.toBe(removed);
});

it('preserves pre-existing redo and caps undo at the active stage', () => {
  const { s, paint, answer } = player();
  const a = paint(0), b = paint(1);
  s.undo();
  s.enterTrial();
  expect(s.canUndo()).toBe(false);
  expect(s.canRedo()).toBe(false);
  const c = paint(2);
  s.undo();
  s.undo();
  expect(answer()).toEqual(new Set([a]));
  s.redo();
  expect(answer()).toEqual(new Set([a, c]));
  s.rejectTrial();
  s.redo();
  expect(answer()).toEqual(new Set([a, b]));
  expect(s.canRedo()).toBe(false);
});

it('keeps grouped edits on accept and rejects all levels including accepted children', () => {
  const { store, s, paint, answer } = player();
  const a = paint(0);
  s.enterTrial();
  const b = paint(1);
  s.enterTrial();
  s.startHistoryGroup();
  const c = paint(2), d = paint(3);
  s.endHistoryGroup();
  s.acceptTrial();
  s.undo();
  expect(answer()).toEqual(new Set([a, b]));
  s.redo();
  expect(answer()).toEqual(new Set([a, b, c, d]));
  s.enterTrial();
  paint(4);
  s.rejectTrial();
  expect(store.getState()).toMatchObject({ trialStage: 0, trialStack: [] });
  expect(answer()).toEqual(new Set([a]));
  s.undo();
  expect(answer().size).toBe(0);
  s.redo();
  expect(answer()).toEqual(new Set([a]));
  expect(s.canRedo()).toBe(false);
});

it('retains problem-layer edits, including those grouped with rejected marks', () => {
  const { store, s, paint, answer } = player();
  const a = paint(0);
  s.enterTrial();
  s.startHistoryGroup();
  const problem = paint(1, 'problem');
  paint(2);
  s.endHistoryGroup();
  s.rejectTrial();
  const clues = () => Object.keys(store.getState().puzzle.problem.surfaces);
  expect(clues()).toEqual([problem]);
  s.undo();
  expect(clues()).toEqual([]);
  expect(answer()).toEqual(new Set([a]));
  s.redo();
  expect(clues()).toEqual([problem]);
  expect(answer()).toEqual(new Set([a]));
});

it('keeps the previous history when speculation exceeds the limit and caps accepted history', () => {
  const { s, paint, answer } = player();
  s.historyManager.setMaxSize(2);
  const a = paint(0);
  s.enterTrial();
  paint(1); paint(2); paint(3);
  s.rejectCurrentTrial();
  s.undo();
  expect(answer().size).toBe(0);
  s.redo();
  s.enterTrial();
  const b = paint(1);
  paint(2); paint(3);
  s.acceptTrial();
  s.undo(); s.undo(); s.undo();
  expect(answer()).toEqual(new Set([a, b]));
  expect(s.canUndo()).toBe(false);
  expect(s.historyManager.getState().entries).toHaveLength(2);
});

it.each([true, false])('replays a resize with its matching answer snapshot after accept=%s', accept => {
  const { store, s, paint, answer } = player(true);
  const a = paint(4);
  s.enterTrial();
  const b = paint(1);
  s.enterTrial();
  paint(2);
  s.resizeGrid({ cols: 3 });
  expect(store.getState().grid.cols).toBe(3);
  s.rejectCurrentTrial();
  if (accept) s.acceptTrial(); else s.rejectTrial();
  expect(answer()).toEqual(new Set(accept ? [b] : []));
  s.undo();
  expect(store.getState()).toMatchObject({ grid: { cols: 5 }, trialStack: [], trialStage: 0 });
  expect(answer()).toEqual(new Set(accept ? [a, b] : [a]));
  s.redo();
  expect(store.getState()).toMatchObject({ grid: { cols: 3 }, trialStack: [], trialStage: 0 });
  expect(answer()).toEqual(new Set(accept ? [b] : []));
});

it('clears speculative and older entries on a new board or clearing the document', () => {
  const { store, s, paint, answer } = player();
  for (const replace of [() => s.clearAll(), () => s.newPuzzle({ rows: 4, cols: 4 })]) {
    paint(0); s.enterTrial(); paint(1);
    replace();
    s.rejectTrial(); s.undo(); s.redo();
    expect(store.getState()).toMatchObject({ trialStage: 0, trialStack: [] });
    expect(answer().size).toBe(0);
    expect(s.canUndo()).toBe(false);
    expect(s.canRedo()).toBe(false);
    s.enterTrial(); paint(2); s.rejectTrial();
    expect(answer().size).toBe(0);
  }
});

it('keeps problem entries inside mixed nested batches and drops pending selections', () => {
  const { store, s, paint, answer } = player();
  const a = paint(0), q = paint(1, 'problem');
  s.enterTrial();
  const action = createBatchAction([createBatchAction([
    { type: 'CLEAR_LAYER', layer: 'answer', previousState: store.getState().puzzle.answer },
    { type: 'CLEAR_LAYER', layer: 'problem', previousState: store.getState().puzzle.problem },
  ])]);
  store.setState(state => applyActionToState(state, action));
  s.historyManager.addAction(action);
  const b = paint(2);
  store.setState({ selectedElements: [b] });
  s.rejectTrial();
  expect(store.getState().selectedElements).toEqual([]);
  expect(answer()).toEqual(new Set([a]));
  s.undo();
  expect(Object.keys(store.getState().puzzle.problem.surfaces)).toEqual([q]);
  expect(answer()).toEqual(new Set([a]));
  s.redo();
  expect(store.getState().puzzle.problem.surfaces).toEqual({});
  expect(answer()).toEqual(new Set([a]));
});

it('does not cross a permanent edit that fell off a nested history', () => {
  const { store, s, paint, answer } = player();
  s.historyManager.setMaxSize(1);
  const a = paint(0);
  s.enterTrial(); s.enterTrial();
  const clue = paint(1, 'problem');
  paint(2); paint(3);
  s.rejectTrial();
  expect(Object.keys(store.getState().puzzle.problem.surfaces)).toEqual([clue]);
  expect(answer()).toEqual(new Set([a]));
  expect(s.canUndo()).toBe(false);
});

it('restores earlier undo if only rejected children overflowed the limit', () => {
  const { s, paint, answer } = player();
  s.historyManager.setMaxSize(1);
  paint(0);
  s.enterTrial(); s.enterTrial();
  paint(1); paint(2);
  s.acceptTrial(); s.rejectTrial();
  s.undo();
  expect(answer().size).toBe(0);
});

it('does not restore an old trial when changing an empty tiling', () => {
  const { store, s, paint, answer } = player(true);
  s.enterTrial(); s.enterTrial();
  s.setGrid({ gridType: 'hex' });
  expect(store.getState()).toMatchObject({ trialStack: [], trialStage: 0, grid: { gridType: 'hex' } });
  s.undo();
  expect(store.getState()).toMatchObject({ trialStack: [], trialStage: 0, grid: { gridType: 'square' } });
  s.enterTrial(); paint(1); s.rejectTrial();
  expect(answer().size).toBe(0);
  expect(s.canRedo()).toBe(true);
  s.redo();
  expect(store.getState().trialStack).toEqual([]);
});

it('keeps a reachable redo prefix when the limit is lowered with unapplied entries', () => {
  const { s, paint, answer } = player();
  const a = paint(0), b = paint(1);
  paint(2); paint(3);
  s.undo(); s.undo(); s.undo(); s.undo();
  s.historyManager.setMaxSize(2);
  s.redo(); s.redo();
  expect(answer()).toEqual(new Set([a, b]));
  expect(s.canRedo()).toBe(false);
});
