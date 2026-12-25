import { windowProjection } from '../../constraints/helpers/gridWindows.js';
import { otherClue, type CluePair } from '../../constraints/helpers/cluePairs';
import { lattice, type Lattice } from '../../constraints/helpers/lattice';
import { isGridTransfer, transferCell } from '../../constraints/helpers/gridTransfer';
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

/** Preserve row and column within each grid. A smaller grid loses cells
 * at its own edges, before surviving positions move with the separator. */
function gridProjection(state: PuzzleStore, before: Lattice, after: Lattice) {
  if (state.workspaceRing === 'inner-board-runs') return windowProjection(before, after);
  const layout = state.workspacePartition;
  if (!layout || !('down' in layout) || !state.workspaceGrids) return;
  const rows = before.h / layout.down, cols = before.w / layout.across;
  const height = after.h / layout.down, width = after.w / layout.across;
  if (![rows, cols, height, width].every(size => Number.isSafeInteger(size) && size > 0)) return;
  return (row: number, col: number) => {
    const y = row % rows, x = col % cols;
    if (y >= height || x >= width) return;
    return after.cell(Math.floor(row / rows) * height + y, Math.floor(col / cols) * width + x);
  };
}

/** Both copies of a shared clue follow the same coordinate mapping.
 * On a fold the lower diagram is the source and the axis occurs once. */
export function resizePairedNumbers(state: PuzzleStore, grid: GridConfig, topology: GridTopology) {
  const before = view(state), after = view({ grid, topology, useTopology: state.useTopology, puzzle: state.puzzle });
  const pair = state.workspaceCluePair;
  if (!before || !after) return;
  const project = gridProjection(state, before, after);
  if (!project && pair !== 'horizontal') return;
  const old = Object.values(state.puzzle.problem.numbers);
  const byCell = new Map(old.map(n => [n.cellId, n]));
  if (byCell.size !== old.length) return;
  const numbers: PuzzleElements['numbers'] = {};
  const fixed = new Set<string>();
  const transfer = state.workspaceBackground;
  let problemSurfaces: PuzzleElements['surfaces'] | undefined;
  // Destinations belong to one of the grids even when their source is
  // on a separate diagram. Keep the same local row and column on resize.
  const reserved = state.workspaceGrids && (transfer === 'reserved' || transfer === 'hint-site');
  if (reserved || isGridTransfer(transfer)) {
    if (!project) return;
    problemSurfaces = {};
    for (const [key, mark] of Object.entries(state.puzzle.problem.surfaces)) {
      const cell = before.cells.get(mark.cellId);
      if (mark.id !== key || !cell) return;
      if (isGridTransfer(transfer) && !transferCell(before, transfer, mark.cellId)) return;
      const retained = project(cell.row - before.top, cell.col - before.left);
      if (!retained) continue;
      if (isGridTransfer(transfer)) {
        const other = transferCell(after, transfer, retained.id);
        if (!other) return;
        fixed.add(other.id);
      }
      problemSurfaces[key] = { ...mark, cellId: retained.id };
      fixed.add(retained.id);
    }
  }
  for (const clue of old) {
    const cell = before.cells.get(clue.cellId);
    if (!cell) return;
    const row = cell.row - before.top, col = cell.col - before.left;
    const other = pair && partner(before, pair, clue.cellId);
    const sibling = other && byCell.get(other.id);
    if (pair && (!sibling || sibling.value !== clue.value)) return;
    if (project) {
      const target = project(row, col);
      if (!target) continue;
      numbers[clue.id] = { ...clue, cellId: target.id };
      fixed.add(target.id);
      continue;
    }
    if (!sibling || pair !== 'horizontal') return;
    const offset = row - Math.floor(before.h / 2);
    if (offset < 0 || offset >= Math.ceil(after.h / 2) || col >= after.w) continue;
    const primary = after.cell(Math.floor(after.h / 2) + offset, col);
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
    for (const [key, mark] of Object.entries((project ? source : retained).surfaces)) {
      if (!project) {
        if (!fixed.has(mark.cellId)) result[key] = mark;
        continue;
      }
      const cell = before.cells.get(mark.cellId);
      if (!cell) continue;
      const target = project(cell.row - before.top, cell.col - before.left);
      if (target && !fixed.has(target.id)) result[key] = { ...mark, cellId: target.id };
    }
    return result;
  };
  return { numbers, surfaces, problemSurfaces };
}
