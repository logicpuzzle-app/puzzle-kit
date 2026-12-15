import { expect, it } from 'vitest';
import { ActionExecutor } from '../store/actionExecutor';
import {
  createAddEdgeAction, createAddWallAction, createBatchAction,
  createRemoveEdgeAction, createRemoveWallAction, type PuzzleAction,
} from '../store/actions';
import { createPuzzleStore } from '../store/puzzleStore';
import { applyActionToState } from '../store/slices/historySlice';
import type { LineElement } from '../types';

function setup() {
  const store = createPuzzleStore().useStore;
  const state = store.getState();
  state.setActiveLayer('answer');
  const executor = new ActionExecutor(state.historyManager);
  executor.setMutator(run => run(change => store.setState(current => change(current))));
  return { store, executor, history: state.historyManager };
}

for (const [kind, add, remove, otherKey] of [
  ['edge', createAddEdgeAction, createRemoveEdgeAction, 'edge-place'],
  ['wall', createAddWallAction, createRemoveWallAction, 'wall-place'],
] as const) {
  const line: LineElement = {
    id: 'saved', edgeId: 'place', style: 'solid', color: '#113344', layer: 'problem', thickness: 'normal',
  };
  const placed = { ...line, lineTarget: kind };
  const unrelated = { ...line, id: otherKey, edgeId: 'other', color: '#ee6600' };
  it.each(['slice', 'executor'])('replays ' + kind + ' by its recorded key through %s including undo and redo', route => {
    const { store, executor, history } = setup();
    const { puzzle } = store.getState();
    const answer = { ...puzzle.answer, lines: { saved: { ...line, layer: 'answer' as const } } };
    const untouched = { [otherKey]: unrelated };
    store.setState({ puzzle: { ...puzzle, problem: { ...puzzle.problem, lines: untouched }, answer } });
    history.clear();
    const run = (action: PuzzleAction) => {
      if (route === 'executor') executor.execute(action);
      else {
        store.setState(s => applyActionToState(s, action));
        history.addAction(action);
      }
    };
    const undo = () => {
      if (route === 'slice') return store.getState().undo();
      executor.executeAllWithoutHistory(history.getUndoActions());
      history.moveToUndo();
    };
    const redo = () => {
      if (route === 'slice') return store.getState().redo();
      executor.executeAllWithoutHistory(history.getRedoActions());
      history.moveToRedo();
    };
    const check = (exists: boolean) => {
      const current = store.getState().puzzle;
      expect(current.problem.lines).toEqual(exists ? { ...untouched, saved: placed } : untouched);
      expect(current.answer).toEqual(answer);
    };
    run(add(line));
    check(true);
    undo();
    check(false);
    redo();
    check(true);
    run(remove('saved', line));
    check(false);
    undo();
    check(true);
    redo();
    check(false);
  });

  it('rejects a missing or mismatched ' + kind + ' record without a second deletion', () => {
    const { store } = setup();
    const { puzzle } = store.getState();
    const lines = { saved: placed, [otherKey]: unrelated };
    store.setState({ puzzle: { ...puzzle, problem: { ...puzzle.problem, lines } } });
    for (const action of [remove('missing', line), remove(otherKey, line),
      remove('saved', { ...line, edgeId: 'another edge' }), add({ ...line, color: '#ffffff' })]) {
      store.setState(s => applyActionToState(s, action));
      expect(store.getState().puzzle.problem.lines).toEqual(lines);
    }
  });

  it('keeps rejected ' + kind + ' actions out of individual, multiple and batch undo records', () => {
    const { executor, history, store } = setup();
    executor.execute(add(line));
    history.clear();
    const duplicate = add({ ...line, edgeId: 'other' });
    const absent = remove('absent', { ...line, id: 'absent' });
    executor.execute(duplicate);
    executor.executeAll([duplicate, absent]);
    executor.execute(createBatchAction([duplicate, absent]));
    expect(history.canUndo()).toBe(false);
    executor.execute(createBatchAction([duplicate, add({ ...line, id: 'new', edgeId: 'two' }), absent]));
    executor.executeAllWithoutHistory(history.getUndoActions());
    expect(store.getState().puzzle.problem.lines).toEqual({ saved: placed });
  });

  it('preserves an explicit target and an opaque ' + kind + ' key even when it names an object property', () => {
    const { executor, store } = setup();
    const special = { ...line, id: '__proto__', lineTarget: 'cell' as const };
    executor.execute(add(special));
    const current = store.getState().puzzle.problem.lines;
    expect(Object.hasOwn(current, special.id)).toBe(true);
    expect(current[special.id]).toEqual(special);
    executor.execute(remove(special.id, special));
    expect(Object.hasOwn(store.getState().puzzle.problem.lines, special.id)).toBe(false);
  });
}
