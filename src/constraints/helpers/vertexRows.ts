import type { GridConfig } from '../../types';
import type { PuzzleStore } from '../../store/slices/types';
import { getVertexIndexMap } from '../../utils/gridUtils';
import { createGridReferenceMaps } from '../../utils/referenceModeMigration';

/** Build the external row-major order on this Grid. Margins are outside it.
 * Convert to Topology only for a session that uses that reference mode. */
export function vertexRows(grid: GridConfig, session?: Pick<PuzzleStore, 'useTopology' | 'topology'>) {
  const map = session?.useTopology && session.topology ? createGridReferenceMaps(grid, session.topology).vertex : undefined;
  if (session?.useTopology && !map) throw Error('No vertex mapping');
  const rows: string[][] = Array.from({ length: grid.rows + 1 }, () => []);
  const seen = new Set<string>();
  for (const [id, index] of getVertexIndexMap(grid)) {
    const r = index.row - (grid.marginTop ?? 0), c = index.col - (grid.marginLeft ?? 0);
    if (!rows[r] || c < 0 || c > grid.cols) continue;
    const key = map ? map.get(id) : id;
    if (key === undefined || seen.has(key) || rows[r][c] !== undefined) throw Error('Invalid or ambiguous vertex');
    seen.add(key);
    rows[r][c] = key;
  }
  if (seen.size !== (grid.rows + 1) * (grid.cols + 1)) throw Error('Missing vertex');
  return rows;
}
