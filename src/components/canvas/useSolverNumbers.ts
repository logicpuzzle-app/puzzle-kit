import { useMemo } from 'react';
import type { PuzzleStore } from '../../store/slices/types';
import { getCellIndexById } from '../../utils/gridUtils';

/** Only a displayed center value can cover the player's number. Compute both
 * from the same board and result, including partial solutions. */
export function useSolverNumbers(
  { grid, topology, useTopology, isSolverMode, solverResult }: PuzzleStore, enabled = true,
) {
  const source = enabled && isSolverMode ? solverResult?.numbers : undefined;
  return useMemo(() => {
    if (!source) return;
    const excluded = new Set([...(grid.voidCells ?? []), ...(grid.disabledCells ?? [])]);
    const centers = new Set<string>();
    const ambiguous = new Set<string>();
    const entries = Object.values(source).filter(num => {
      const id = num.cellId;
      if (typeof id !== 'string' || num.value == null || num.value === '' || excluded.has(id)) return false;
      if (useTopology ? topology?.cells.get(id)?.id !== id : !getCellIndexById(id, grid)) return false;
      if (num.position === 'center') {
        if (centers.has(id)) ambiguous.add(id);
        centers.add(id);
      }
      return true;
    });
    for (const id of ambiguous) centers.delete(id);
    const numbers = ambiguous.size
      ? entries.filter(num => num.position !== 'center' || centers.has(num.cellId))
      : entries;
    return { centers, numbers };
  }, [source, grid, topology, useTopology]);
}
