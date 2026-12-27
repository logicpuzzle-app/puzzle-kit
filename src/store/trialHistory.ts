import type { GridGeometrySnapshot, PuzzleAction } from './actions';

// Grid edits carry both the puzzle and the matching stack on each side of
// the edit. Each saved answer has already been projected into that side's
// reference mode. Never move an annotation from one side to the other.
function finishSnapshot(snapshot: GridGeometrySnapshot, accept: boolean): GridGeometrySnapshot {
  const state = snapshot.editingState;
  const answer = state?.trialStack.at(-1);
  if (!state || !answer) return snapshot;
  return { ...snapshot, editingState: {
    ...state,
    trialStack: state.trialStack.slice(0, -1),
    trialStage: state.trialStage - 1,
    ...(!accept && { puzzle: { ...state.puzzle, answer }, selectedElements: [] }),
  } };
}

/** Keep a stage's applied edits, optionally removing only its answer input. */
export function finishTrialAction(action: PuzzleAction, accept: boolean): PuzzleAction | null {
  if (action.type === 'BATCH') {
    const actions = action.actions.flatMap(child => finishTrialAction(child, accept) ?? []);
    return actions.length ? { ...action, actions } : null;
  }
  if (action.type === 'EDIT_GRID_GEOMETRY') {
    return { ...action, before: finishSnapshot(action.before, accept), after: finishSnapshot(action.after, accept) };
  }
  if (accept || action.type === 'SET_ACTIVE_LAYER') return action;
  if ('element' in action) return action.element.layer === 'answer' ? null : action;
  if ('layer' in action && action.layer === 'answer') return null;
  return action;
}
