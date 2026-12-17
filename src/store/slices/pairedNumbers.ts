import { otherClue, type CluePair } from '../../constraints/helpers/cluePairs';
import { lattice, type Lattice } from '../../constraints/helpers/lattice';
import type { GridConfig, NumberElement, PuzzleElements } from '../../types';
import { generateNumberId } from '../../utils/idGenerator';
import type { GridTopology } from '../../utils/topology/types';
import type { PuzzleStore } from './types';

type Geometry = Pick<PuzzleStore, 'grid' | 'topology' | 'useTopology' | 'puzzle' | 'workspaceCluePair'>;
const view = (state: Geometry) => lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });

function partner(board: Lattice, pair: CluePair, id: string) {
  const cell = board.cells.get(id);
  if (!cell) return;
  const site = otherClue(pair, board.h, board.w, cell.row - board.top, cell.col - board.left);
  return site && board.cell(...site);
}

/** Return the selected site first. A site on the axis occurs only once. */
export function pairedSites(state: Geometry, id: string) {
  const board = view(state), pair = state.workspaceCluePair;
  const other = board && pair && partner(board, pair, id);
  if (!board || !pair || !other || partner(board, pair, other.id)?.id !== id) return;
  return id === other.id ? [id] : [id, other.id];
}

export function relatedNumbers(state: PuzzleStore, clue: NumberElement) {
  const sites = pairedSites(state, clue.cellId);
  if (!sites) return;
  const numbers = Object.values(state.puzzle.problem.numbers).filter(n => sites.includes(n.cellId));
  if (numbers.length !== sites.length || new Set(numbers.map(n => n.cellId)).size !== sites.length ||
      numbers.some(n => n.position !== 'center' || n.value !== clue.value)) return;
  return numbers;
}

/** Keep coordinates relative to the source diagram (the left grid or
 * the lower half). A clue on a fold axis has a single representation. */
export function resizePairedNumbers(state: PuzzleStore, grid: GridConfig, topology: GridTopology) {
  const before = view(state), after = view({ grid, topology, useTopology: state.useTopology, puzzle: state.puzzle });
  const pair = state.workspaceCluePair;
  if (!before || !after || !pair) return;
  const adjacent = pair === 'adjacent-grids';
  if (adjacent && (before.w !== 2 * before.h || after.w !== 2 * after.h)) return;
  const old = Object.values(state.puzzle.problem.numbers);
  const byCell = new Map(old.map(n => [n.cellId, n]));
  if (byCell.size !== old.length) return;
  const numbers: PuzzleElements['numbers'] = {};
  const fixed = new Set<string>();
  for (const clue of old) {
    const cell = before.cells.get(clue.cellId);
    const other = partner(before, pair, clue.cellId);
    const sibling = other && byCell.get(other.id);
    if (!cell || !sibling || sibling.value !== clue.value) return;
    const row = cell.row - before.top, col = cell.col - before.left;
    const offset = adjacent ? row : row - Math.floor(before.h / 2);
    if (adjacent ? col >= Math.min(before.h, after.h) || row >= after.h :
      offset < 0 || offset >= Math.ceil(after.h / 2) || col >= after.w) continue;
    const primary = after.cell(adjacent ? row : Math.floor(after.h / 2) + offset, col);
    const secondary = primary && partner(after, pair, primary.id);
    if (!primary || !secondary) return;
    numbers[clue.id] = { ...clue, cellId: primary.id };
    fixed.add(primary.id);
    if (primary.id !== secondary.id) {
      const id = sibling.id !== clue.id ? sibling.id : generateNumberId();
      numbers[id] = { ...sibling, id, cellId: secondary.id };
      fixed.add(secondary.id);
    }
  }
  // When the seam moves, a surviving mark on the right must stay on the
  // right. Read the old layer before the normal rectangular crop.
  const surfaces = (source: PuzzleElements, retained: PuzzleElements) => {
    const result: PuzzleElements['surfaces'] = {};
    for (const [key, mark] of Object.entries((adjacent ? source : retained).surfaces)) {
      if (!adjacent) {
        if (!fixed.has(mark.cellId)) result[key] = mark;
        continue;
      }
      const cell = before.cells.get(mark.cellId);
      if (!cell) continue;
      const row = cell.row - before.top, x = cell.col - before.left;
      const col = x % before.h;
      if (row >= after.h || col >= after.h) continue;
      const target = after.cell(row, x < before.h ? col : after.h + col);
      if (target && !fixed.has(target.id)) result[key] = { ...mark, cellId: target.id };
    }
    return result;
  };
  return { numbers, surfaces };
}
