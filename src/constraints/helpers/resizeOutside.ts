import type { GridConfig, OutsideClue, PuzzleElements } from '../../types';
import { isOutsideSymbol, leadingSide, outsideLimit, outsidePositions, type OutsideSymbol } from './perimeter';
import { readOutsideSymbol } from './outsideSymbol';
import { outsideKind } from '../inputProfile';
import { outsideClues, readRuns, type OutsideKind } from './runClues';

interface Source {
  grid: GridConfig;
  currentSchemaId: string | null;
  workspaceOutside?: OutsideKind | OutsideSymbol;
}

/** A row/column clue is indexed relative to the playable area. A change to
 * padding or margins must never move it. Keep the record key for history. */
export function resizeOutside(source: Source, problem: PuzzleElements, target: GridConfig) {
  const keep = { problem, removed: 0 };
  const { grid } = source;
  if ((!problem.rowClues && !problem.colClues) || target.gridType !== 'square' || grid.gridType !== 'square' ||
      (grid.rows <= target.rows && grid.cols <= target.cols) ||
      ![target.rows, target.cols].every(n => Number.isSafeInteger(n) && n > 0)) return keep;
  const kind = source.currentSchemaId === null ? source.workspaceOutside : outsideKind(source.currentSchemaId);
  // Never silently repair an ambiguous or already invalid import.
  if (!kind || !outsideClues(problem, kind, grid.rows, grid.cols)) return keep;
  const next = { ...problem };
  let removed = 0;
  for (const [field, axis, count, length] of [
    ['rowClues', 'row', target.rows, target.cols],
    ['colClues', 'col', target.cols, target.rows],
  ] as const) {
    const records = problem[field];
    if (!records) continue;
    const fits = (clue: OutsideClue) => clue[axis]! < outsidePositions(kind, count) &&
      (isOutsideSymbol(kind) ? readOutsideSymbol(kind, clue.text, length, clue.side ?? leadingSide(axis)) : readRuns(clue.values.join(',') || '0', kind, outsideLimit(kind, length, count)));
    const retained = Object.entries(records).filter(([, clue]) => fits(clue));
    const lost = Object.keys(records).length - retained.length;
    if (!lost) continue;
    next[field] = Object.fromEntries(retained);
    removed += lost;
  }
  return removed ? { problem: next, removed } : keep;
}
