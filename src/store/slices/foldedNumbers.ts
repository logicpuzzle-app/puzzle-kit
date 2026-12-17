import { lattice, type Lattice } from '../../constraints/helpers/lattice';
import type { GridConfig, NumberElement, PuzzleElements } from '../../types';
import { generateNumberId } from '../../utils/idGenerator';
import type { GridTopology } from '../../utils/topology/types';
import type { PuzzleStore } from './types';

type Geometry = Pick<PuzzleStore, 'grid' | 'topology' | 'useTopology' | 'puzzle'>;
const view = (state: Geometry) => lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });

function partner(board: Lattice, id: string) {
  const cell = board.cells.get(id);
  if (!cell) return;
  return board.cell(board.h - 1 - (cell.row - board.top), cell.col - board.left);
}

/** Return the selected site first. A site on the axis occurs only once. */
export function foldedSites(state: Geometry, id: string) {
  const board = view(state);
  const other = board && partner(board, id);
  if (!board || !other || partner(board, other.id)?.id !== id) return;
  return id === other.id ? [id] : [id, other.id];
}

export function relatedNumbers(state: PuzzleStore, clue: NumberElement) {
  const sites = foldedSites(state, clue.cellId);
  if (!sites) return;
  const numbers = Object.values(state.puzzle.problem.numbers).filter(n => sites.includes(n.cellId));
  if (numbers.length !== sites.length || new Set(numbers.map(n => n.cellId)).size !== sites.length ||
      numbers.some(n => n.position !== 'center' || n.value !== clue.value)) return;
  return numbers;
}

/** Keep positions relative to the lower diagram's top left. When going
 * from odd to even a site on the former axis gets a distinct counterpart.
 * On the reverse change it collapses to a single clue. */
export function resizeFoldedNumbers(state: PuzzleStore, grid: GridConfig, topology: GridTopology) {
  const before = view(state), after = view({ grid, topology, useTopology: state.useTopology, puzzle: state.puzzle });
  if (!before || !after) return;
  const old = Object.values(state.puzzle.problem.numbers);
  const byCell = new Map(old.map(n => [n.cellId, n]));
  if (byCell.size !== old.length) return;
  const result: PuzzleElements['numbers'] = {};
  const fixed = new Set<string>();
  for (const clue of old) {
    const cell = before.cells.get(clue.cellId);
    const other = partner(before, clue.cellId);
    const sibling = other && byCell.get(other.id);
    if (!cell || !sibling || sibling.value !== clue.value) return;
    const offset = cell.row - before.top - Math.floor(before.h / 2);
    const col = cell.col - before.left;
    if (offset < 0 || offset >= Math.ceil(after.h / 2) || col >= after.w) continue;
    const lower = after.cell(Math.floor(after.h / 2) + offset, col);
    const upper = lower && partner(after, lower.id);
    if (!lower || !upper) return;
    result[clue.id] = { ...clue, cellId: lower.id };
    fixed.add(lower.id);
    if (lower.id !== upper.id) {
      const id = sibling.id !== clue.id ? sibling.id : generateNumberId();
      result[id] = { ...sibling, id, cellId: upper.id };
      fixed.add(upper.id);
    }
  }
  return { numbers: result, fixed };
}
