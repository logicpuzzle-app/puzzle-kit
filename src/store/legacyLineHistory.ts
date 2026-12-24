import type { PuzzleState } from '../types';
import type { AddEdgeAction, AddWallAction, RemoveEdgeAction, RemoveWallAction } from './actions';

type LegacyLineAction = AddEdgeAction | RemoveEdgeAction | AddWallAction | RemoveWallAction;

/** Compatibility actions only supply the missing target kind. An edge reference
 * locates a line on the board and must never choose its storage key. */
export function applyLegacyLine(puzzle: PuzzleState, action: LegacyLineAction): PuzzleState {
  const { element } = action;
  const { id, layer } = element;
  const data = puzzle[layer];
  const target = action.type === 'ADD_EDGE' || action.type === 'REMOVE_EDGE' ? 'edge' : 'wall';
  const lineTarget = element.lineTarget ?? target;
  const exists = Object.hasOwn(data.lines, id);

  if (action.type === 'ADD_EDGE' || action.type === 'ADD_WALL') {
    if (exists) return puzzle;
    return { ...puzzle, [layer]: {
      ...data, lines: { ...data.lines, [id]: { ...element, lineTarget } },
    } };
  }

  const current = data.lines[id];
  if (!exists || action.id !== id || current.id !== id || current.layer !== layer ||
      (current.lineTarget ?? target) !== lineTarget || current.edgeId !== element.edgeId ||
      current.from !== element.from || current.to !== element.to ||
      current.fromType !== element.fromType || current.toType !== element.toType) return puzzle;
  const lines = { ...data.lines };
  delete lines[id];
  return { ...puzzle, [layer]: { ...data, lines } };
}
