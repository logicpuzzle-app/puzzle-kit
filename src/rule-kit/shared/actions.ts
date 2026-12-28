import {
  createAddLineAction, createAddNumberAction, createAddSurfaceAction, createAddSymbolAction,
  createRemoveLineAction, createRemoveNumberAction, createRemoveSurfaceAction, createRemoveSymbolAction,
  createBatchAction, type PuzzleAction,
} from '../../store/actions';
import { applyActionToState } from '../../store/slices/historySlice';
import type { PuzzleStore } from '../../store/slices/types';
import type { StoreApi } from 'zustand';
import { structuralKey } from '../sets';
import { answerEntry, readAnswer, type Entry } from './answer';
import { inputContext, inputProjection } from './board';
import { blankInput, clue, requireInput, settingsFor, stroke } from './marks';
import type { Fields, InputModule, InputSettings, InputProfile, Location, Mark } from './profile';
import type { Target } from './targets';

function remove(entry: Entry) {
  if ('symbolType' in entry) return createRemoveSymbolAction(entry.id, entry);
  if ('value' in entry) return createRemoveNumberAction(entry.id, entry);
  if ('style' in entry) return createRemoveLineAction(entry.id, entry);
  return createRemoveSurfaceAction(entry.id, entry);
}
function add(entry: Entry) {
  if ('symbolType' in entry) return createAddSymbolAction(entry);
  if ('value' in entry) return createAddNumberAction(entry);
  if ('style' in entry) return createAddLineAction(entry);
  return createAddSurfaceAction(entry);
}

type Store = StoreApi<PuzzleStore>;

export function inputView(state: PuzzleStore, spec: InputProfile, api: InputModule) {
  const view = inputProjection(inputContext(state), spec, api);
  const answer = readAnswer(view.layout, state.puzzle.answer, 'check');
  const saved = state.trialStack.map(layer => readAnswer(view.layout, layer, 'check').values);
  // Trial color is a display property. Never serialize trial depth or
  // confuse a replacement with a surviving mark at the same position.
  const trial = saved.length ? { levels: { [spec.layer]: answer.values.map((value, i) =>
    value === null ? 0 : saved.reduce((level, previous, index) =>
      previous[i] === value ? level : index + 1, 0)) } } : undefined;
  return { ...view, api, spec, answer, trial, source: state };
}
export type InputView = ReturnType<typeof inputView>;

function editable(store: Store, view: InputView, layer: 'problem' | 'answer', clearProblem = false) {
  const state = store.getState();
  const { source } = view;
  return (clearProblem || state.activeLayer === layer) && !state.isSolving && !state.isSolverMode && !state.previewGrid &&
    state.currentSchemaId === null && state.grid === source.grid && state.topology === source.topology &&
    state.useTopology === source.useTopology && state.puzzle === source.puzzle && state.trialStack === source.trialStack &&
    (layer === 'answer' || !state.isPlayerMode);
}

function parameters(view: InputView, next: InputSettings): PuzzleAction {
  return { type: 'SET_RULE_PARAMETERS', before: { ruleParameters: view.source.puzzle.problem.ruleParameters },
    after: { ruleParameters: { inputs: next } } };
}

// Validate a proposed edit before recording it. New givens can lock one or
// several player marks. Undo must restore those marks in the same step.
function commit(store: Store, view: InputView, changes: PuzzleAction[], problem: boolean) {
  const clearProblem = problem && changes[0]?.type === 'CLEAR_LAYER';
  if (!changes.length || !editable(store, view, problem ? 'problem' : 'answer', clearProblem)) return false;
  const current = store.getState();
  const apply = () => applyActionToState(current, createBatchAction(changes));
  let next = apply();
  if (!next.puzzle) return false;
  if (problem) {
    try {
      const { layout } = inputProjection(inputContext({ ...current, puzzle: next.puzzle }), view.spec, view.api);
      for (const [slot, entry] of view.answer.entries) {
        const value = view.answer.values[slot];
        if (layout.fixed[slot] !== null || value === null || value > layout.max) changes.push(remove(entry));
      }
      next = apply();
      requireInput(next.puzzle);
      readAnswer(layout, next.puzzle.answer, 'check');
      // Cancelling a saved trial must remain valid on the edited puzzle.
      for (const saved of current.trialStack) readAnswer(layout, saved, 'check');
    } catch {
      return false;
    }
  }
  const action = createBatchAction(changes);
  store.setState(next);
  current.historyManager.addAction(action);
  return true;
}

// The workspace keeps these operations in memory. Files carry only the
// validated input data and cannot supply a handler.
export function inputWorkspace(store: Store, spec: InputProfile, api: InputModule) {
  return {
    fresh: (rows: number, cols: number) => settingsFor(blankInput(api, spec, rows, cols), spec),
    clearProblem() {
      let view: InputView;
      try {
        view = inputView(store.getState(), spec, api);
      } catch {
        return false;
      }
      const previousState = view.source.puzzle.problem;
      return commit(store, view, [
        { type: 'CLEAR_LAYER', layer: 'problem', previousState },
        { type: 'SET_RULE_PARAMETERS', before: {}, after: { ruleParameters: previousState.ruleParameters } },
      ], true);
    },
    canResize(next: Parameters<typeof inputContext>[0] & Pick<PuzzleStore, 'trialStack'>) {
      try {
        const { layout } = inputProjection(inputContext(next), spec, api);
        readAnswer(layout, next.puzzle.answer, 'check');
        for (const saved of next.trialStack) readAnswer(layout, saved, 'check');
        return true;
      } catch {
        return false;
      }
    },
  };
}

export function setInputFields(store: Store, view: InputView, values: Fields) {
  const prior = view.source.puzzle.problem.ruleParameters?.inputs;
  if (!prior || structuralKey(prior.values) === structuralKey(values)) return false;
  return commit(store, view, [parameters(view, { ...prior, values: structuredClone(values) })], true);
}

export function writeClue(store: Store, view: InputView, field: Location, target: Target, value: Mark) {
  return writeClues(store, view, field, new Map([[target, value]]));
}

export function writeClues(store: Store, view: InputView, field: Location, marks: ReadonlyMap<Target, Mark>) {
  const { mapping, source, api, spec, board, refs } = view;
  const inputs = source.puzzle.problem.ruleParameters?.inputs;
  const targets = mapping.problem[field];
  if (!inputs || !editable(store, view, 'problem')) return false;
  const options = api.genreOptions(spec.genre, board);
  const changes: PuzzleAction[] = [];
  let corner = false;
  for (const [target, value] of marks) {
    const slot = targets.index[target.kind].get(target.id);
    if (slot === undefined || targets.items[slot] !== target) return false;
    const previous = refs[field].get(slot);
    const erase = value === null || (field === 'borders' && value === 0);
    if ((erase && !previous) || (!erase && board[field]?.[slot] === value)) continue;
    if (!erase && field !== 'borders' && options.canPlace && !options.canPlace(board, field, slot, value)) return false;
    if (previous) changes.push(remove(previous));
    if (!erase) {
      if (field === 'borders' && value !== 1) return false;
      changes.push(add(field === 'borders' ? stroke(target, 'problem') : clue(target, field, value)));
      corner ||= field === 'outside' && target.kind === 'vertex';
    }
  }
  if (changes.length && field !== 'cells' && (!inputs.arrays.includes(field) || (corner && !inputs.corners))) {
    changes.unshift(parameters(view, {
      ...inputs, arrays: [...new Set([...inputs.arrays, field])], ...(corner && { corners: true }),
    }));
  }
  return commit(store, view, changes, true);
}

/** One pointer gesture may cover many live targets. Validate them all
 * before applying a group; a stale pointer cannot edit a replacement board. */
export function writeAnswers(store: Store, view: InputView, marks: ReadonlyMap<Target, number | null>) {
  if (!editable(store, view, 'answer')) return false;
  const { answer, layout } = view;
  const changes: PuzzleAction[] = [];
  for (const [target, value] of marks) {
    const slot = layout.targets.index[target.kind].get(target.id);
    if (slot === undefined || layout.targets.items[slot] !== target || layout.fixed[slot] !== null ||
        (value !== null && (!Number.isInteger(value) || value < 0 || value > layout.max))) return false;
    if (answer.values[slot] === value) continue;
    const previous = answer.entries.get(slot);
    if (previous) changes.push(remove(previous));
    if (value !== null) changes.push(add(answerEntry(layout, target, value)));
  }
  return commit(store, view, changes, false);
}
