import {
  createAddLineAction, createAddNumberAction, createAddSurfaceAction, createAddSymbolAction,
  createRemoveLineAction, createRemoveNumberAction, createRemoveSurfaceAction, createRemoveSymbolAction,
  createAddSpecialAction, createRemoveSpecialAction, createBatchAction, type PuzzleAction,
} from '../../store/actions';
import { applyActionToState } from '../../store/slices/historySlice';
import type { PuzzleStore } from '../../store/slices/types';
import type { StoreApi } from 'zustand';
import { structuralKey } from '../sets';
import { answerEntry, readAnswer, type Entry } from './answer';
import { hexLayout } from './hexLayout';
import { inputContext, inputProjection } from './board';
import { blankInput, growthArrow, problemMark, requireInput, settingsFor, sideCount } from './marks';
import type { Fields, InputModule, InputSettings, InputProfile, Location, Mark } from './profile';
import type { Drawing } from './shapes';
import { inputTargets, targetSlot, type InputTargets, type Target } from './targets';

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
  const trial = saved.length ? { levels: Object.fromEntries(answer.layers.map(({ layer, values }) => [
    layer, values.map((value, i) => value === null ? 0 : saved.reduce((level, previous, index) =>
      previous[layer][i] === value ? level : index + 1, 0)),
  ])) } : undefined;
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

// Recheck a live map even when a host mutates the topology object in place.
// A valid identifier alone cannot tell us whether it still occupies the same site.
function sameProjection(state: PuzzleStore, view: InputView) {
  const current = inputProjection(inputContext(state), view.spec, view.api);
  if (structuralKey(current.board) !== structuralKey(view.board) ||
      structuralKey(current.mapping.rows) !== structuralKey(view.mapping.rows) ||
      view.mapping.panels && structuralKey(current.mapping.answer('border').items) !== structuralKey(view.mapping.answer('border').items) ||
      view.spec.vertexSegments && structuralKey(current.mapping.points) !== structuralKey(view.mapping.points)) return;
  return current.mapping;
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
      if ((view.mapping.hex || view.mapping.faces || view.mapping.panels || view.spec.topology === 'cell-arcs') && !sameProjection(current, view)) return false;
      const { layout } = inputProjection(inputContext({ ...current, puzzle: next.puzzle }), view.spec, view.api);
      for (const previous of view.answer.layers) {
        const currentLayer = layout.layers.find(item => item.layer === previous.layer);
        requireInput(currentLayer);
        for (const [slot, entry] of previous.entries) {
          const value = previous.values[slot];
          // A new or removed dot can shift every later answer slot. Look
          // up retained strokes by their actual endpoints on the new board.
          const nextSlot = previous.targets.pairs || previous.targets.parts ? targetSlot(currentLayer.targets, previous.targets.items[slot]) : slot;
          if (nextSlot === undefined || currentLayer.fixed[nextSlot] !== null || value === null || !currentLayer.accepts(value))
            changes.push(remove(entry));
        }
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
    fresh: (rows: number, cols: number) => {
      const blank = blankInput(api, spec, rows, cols);
      // There are no addressable cells until the workspace is mounted.
      requireInput(!blank.growthArrows?.length);
      return settingsFor(blank, spec);
    },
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
  const changes: PuzzleAction[] = [parameters(view, { ...prior, values: structuredClone(values) })];
  if (view.spec.genre === 'tawamurenga') {
    // Reflow the edge bricks in the same history step as their clues and player marks.
    try {
      const { board, api } = view;
      const draft = { ...board, cells: board.cells.map(() => null), brickLayout: values.brickLayout };
      const { centers } = hexLayout(draft, api, api.genreOptions(board.genre, draft));
      for (const [slot, mark] of view.refs.cells)
        if (!centers[slot]) changes.push(remove(mark));
    } catch {
      return false;
    }
  }
  return commit(store, view, changes, true);
}

export function setFigures(store: Store, view: InputView, figures: Drawing[]) {
  const prior = view.source.puzzle.problem.ruleParameters?.inputs;
  if (!prior || !view.spec.fields?.includes('figures') || structuralKey(prior.figures ?? []) === structuralKey(figures))
    return false;
  return commit(store, view, [parameters(view, { ...prior, figures: structuredClone(figures) })], true);
}

/** Preserve the meaning of every higher-numbered clue when an unused
 * miniature is removed. The whole renumbering is a single history entry. */
export function deleteFigure(store: Store, view: InputView, index: number) {
  const prior = view.source.puzzle.problem.ruleParameters?.inputs;
  const figures = prior?.figures;
  if (!figures || !Number.isInteger(index) || !figures[index] || view.board.cells.includes(index + 1)) return false;
  const changes: PuzzleAction[] = [parameters(view, { ...prior, figures: figures.filter((_, i) => i !== index) })];
  for (const marker of Object.values(view.source.puzzle.problem.symbols)) {
    const mark = marker.ruleClue;
    if (mark?.field === 'cells' && typeof mark.value === 'number' && mark.value > index + 1) {
      changes.push(remove(marker), add({ ...marker, ruleClue: { ...mark, value: mark.value - 1 } }));
    }
  }
  return commit(store, view, changes, true);
}

export function writeGrowth(store: Store, view: InputView, path: readonly Target[], erase = false) {
  const { mapping, source, spec } = view;
  const { ruleParameters, specials } = source.puzzle.problem;
  const prior = ruleParameters?.inputs;
  if (!prior || !spec.fields?.includes('growthArrows') || !path.length || !editable(store, view, 'problem')) return false;
  const cells = mapping.problem.cells;
  for (const point of path) {
    const slot = cells.index.cell.get(point.id);
    if (point.kind !== 'cell' || slot === undefined || cells.items[slot] !== point) return false;
  }
  const arrows = Object.values(specials);
  if (erase || path.length === 1) {
    const ids = new Set(path.map(point => point.id));
    const deletions = arrows.filter(arrow => arrow.points.some(id => ids.has(id)));
    return commit(store, view, deletions.map(arrow => createRemoveSpecialAction(arrow.id, arrow)), true);
  }
  const order = 1 + Math.max(-1, ...arrows.map(arrow => Number(arrow.data!.growthOrder)));
  const arrow = growthArrow(path.map(point => point.id), order, specials);
  const changes: PuzzleAction[] = [createAddSpecialAction(arrow)];
  if (!prior.growth) changes.unshift(parameters(view, { ...prior, growth: true }));
  return commit(store, view, changes, true);
}

export function writeClue(store: Store, view: InputView, field: Location, target: Target, value: Mark) {
  return writeClues(store, view, field, new Map([[target, value]]));
}

export function writeClues(store: Store, view: InputView, toolField: Location, marks: ReadonlyMap<Target, Mark>) {
  const { mapping, source, board, refs } = view;
  const inputs = source.puzzle.problem.ruleParameters?.inputs;
  const arrays = new Set(inputs?.arrays);
  if (!inputs || !editable(store, view, 'problem')) return false;
  // Validate placement on the complete candidate in inputProjection.
  // Testing a moved endpoint against the old board would see two starts.
  const changes: PuzzleAction[] = [];
  let corner = false;
  for (const [target, value] of marks) {
    // A single drag may add clues to both panels. Only the right panel
    // needs an optional array, even if it is the first mark of the drag.
    const field = toolField === 'cells' && target.panel === 'right' ? 'secondCells' : toolField;
    const targets = mapping.problem[field];
    const slot = targetSlot(targets, target);
    if (slot === undefined || targets.items[slot] !== target) return false;
    const previous = refs[field].get(slot);
    const erase = value === null || (field === 'borders' && value === 0);
    if ((erase && !previous) || (!erase && board[field]?.[slot] === value)) continue;
    if (previous) changes.push(remove(previous));
    if (!erase) {
      if (field === 'borders' && value !== 1) return false;
      if (target.side && field === 'edgeClues' && !(view.spec.genre === 'honey-dozen' && value === 'dozen' ||
          view.spec.genre === 'turtle-shell-loop' && sideCount(value))) return false;
      if (field !== 'cells') arrays.add(field);
      changes.push(add(problemMark(target, field, value)));
      corner ||= field === 'outside' && target.kind === 'vertex';
    }
  }
  if (changes.length && (arrays.size !== inputs.arrays.length || (corner && !inputs.corners))) {
    changes.unshift(parameters(view, {
      ...inputs, arrays: [...arrays], ...(corner && { corners: true }),
    }));
  }
  return commit(store, view, changes, true);
}

/** One pointer gesture may cover many live targets. Validate them all
 * before applying a group; a stale pointer cannot edit a replacement board. */
export function writeAnswers(store: Store, view: InputView, marks: ReadonlyMap<Target, number | null>) {
  if (!marks.size || !editable(store, view, 'answer')) return false;
  // A topology's maps can be edited in place. Re-resolve the live references
  // once per gesture before accepting targets from the drawing's projection.
  let live: InputTargets;
  try {
    const state = store.getState();
    if (view.spec.topology === 'pairs' || view.spec.topology === 'cell-arcs' ||
        view.spec.vertexSegments || view.mapping.hex || view.mapping.faces || view.mapping.panels) {
      const resolved = sameProjection(state, view);
      if (!resolved) return false;
      live = resolved;
    } else live = inputTargets(inputContext(state), view.spec);
  } catch {
    return false;
  }
  if (live.h !== view.mapping.h || live.w !== view.mapping.w) return false;
  const changes: PuzzleAction[] = [];
  for (const [target, value] of marks) {
    const matches = view.answer.layers.filter(({ kind, targets }) => {
      if (kind !== target.kind) return false;
      const slot = targetSlot(targets, target);
      return slot !== undefined && targets.items[slot] === target;
    });
    if (matches.length !== 1) return false;
    const [layer] = matches;
    const slot = targetSlot(layer.targets, target);
    const table = live.answer(layer.layer);
    const at = targetSlot(table, target);
    if (slot === undefined || at !== slot || structuralKey(table.items[at]) !== structuralKey(target) ||
        layer.fixed[slot] !== null ||
        (value !== null && !layer.accepts(value))) return false;
    if (layer.values[slot] === value) continue;
    const previous = layer.entries.get(slot);
    if (previous) changes.push(remove(previous));
    if (value !== null) changes.push(add(answerEntry(layer, target, value)));
  }
  return commit(store, view, changes, false);
}
