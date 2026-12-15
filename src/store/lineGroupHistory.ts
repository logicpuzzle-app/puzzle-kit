import type { DataLayerType, LineGroup, PuzzleState } from '../types';
import type { EditLineGroupsAction, LineGroupSnapshot, UpdateLineAction } from './actions';

type Groups = Record<string, LineGroup>;

export function withoutMember(groups: Groups, id: string): Groups {
  const result = { ...groups };
  for (const [key, group] of Object.entries(groups)) {
    if (!group.lineIds.includes(id)) continue;
    const lineIds = group.lineIds.filter(member => member !== id);
    if (lineIds.length < 2) delete result[key];
    else result[key] = { ...group, lineIds };
  }
  return result;
}

function sameGroups(a: Groups = {}, b: Groups = {}) {
  return Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([id, group]) => {
    const next = b[id];
    return next === group || (next?.id === group.id && group.groupType === next.groupType &&
      group.layer === next.layer && group.lineIds.length === next.lineIds.length &&
      group.lineIds.every((line, i) => next.lineIds[i] === line));
  });
}

/** Keep group order and the original absence of lineGroups. Only store segments that changed. */
export function lineGroupEdit(
  puzzle: PuzzleState, layer: DataLayerType, groups: Groups,
  directions: ReadonlyMap<string, 'forward' | 'backward'> = new Map(),
): EditLineGroupsAction | undefined {
  const data = puzzle[layer];
  const changed = !sameGroups(data.lineGroups, groups);
  const before: LineGroupSnapshot = { groups: data.lineGroups, lines: {} };
  const after: LineGroupSnapshot = { groups: changed ? groups : data.lineGroups, lines: {} };
  for (const [id, arrowDirection] of directions) {
    const segment = data.lines[id];
    if (segment?.id !== id || segment.layer !== layer || segment.arrowDirection === arrowDirection) continue;
    before.lines[id] = segment;
    after.lines[id] = { ...segment, arrowDirection };
  }
  if (!changed && !Object.keys(after.lines).length) return;
  return { type: 'EDIT_LINE_GROUPS', layer, before, after };
}

export function applyLineEdit(puzzle: PuzzleState, action: EditLineGroupsAction | UpdateLineAction): PuzzleState {
  const layer = action.layer;
  const data = { ...puzzle[layer] };
  if (action.type === 'UPDATE_LINE') {
    const { id, newElement } = action;
    if (data.lines[id]?.id !== id || data.lines[id].layer !== layer ||
        newElement.id !== id || newElement.layer !== layer) return puzzle;
    data.lines = { ...data.lines, [id]: newElement };
  } else {
    const { groups, lines } = action.after;
    if (groups === undefined) delete data.lineGroups;
    else data.lineGroups = groups;
    if (Object.keys(lines).length) data.lines = { ...data.lines, ...lines };
  }
  return { ...puzzle, [layer]: data };
}
