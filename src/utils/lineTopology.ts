import type { GridConfig, LineElement, LineGridPoint } from '../types';
import type { GridTopology } from './topology/types';
import { createGridReferenceMaps } from './referenceModeMigration';
import { resolveBoardPoint } from './lineReferences';

/** Only the old topology file format without a snapshot accepted Grid keys
 * alongside generated topology keys. Resolve the two declared sets at once.
 * A collision with different destinations cannot be migrated safely. */
export const remapLineEdgeIdsForTopology = (
  lines: Record<string, LineElement>,
  topology: GridTopology,
  grid: GridConfig
): Record<string, LineElement> => {
  const graph = topology.exclusionBase ?? topology;
  const ctx = { grid, topology: graph, useTopology: true };
  let maps: ReturnType<typeof createGridReferenceMaps> | undefined;
  try {
    maps = createGridReferenceMaps(grid, topology);
  } catch {
    // Edited and irregular graphs have no Grid namespace.
  }
  const resolve = (key: string, type?: LineGridPoint) => {
    const kinds: LineGridPoint[] = type === undefined ? ['cell', 'vertex', 'edge'] : [type];
    const results: { type: LineGridPoint; id: string }[] = [];
    for (const kind of kinds) {
      const existing = resolveBoardPoint(key, kind, ctx);
      const mapped = maps?.[kind]?.get(key);
      if (existing) results.push({ type: kind, id: existing.id });
      if (mapped !== undefined && mapped !== existing?.id) results.push({ type: kind, id: mapped });
    }
    if (results.length !== 1) throw new Error('Cannot identify a unique legacy line reference');
    return results[0];
  };
  return Object.fromEntries(Object.entries(lines).map(([id, line]) => {
    if (line.isFree) return [id, line];
    const result = { ...line };
    if (line.edgeId !== undefined) result.edgeId = resolve(line.edgeId, 'edge').id;
    if (line.from !== undefined || line.to !== undefined) {
      if (line.from === undefined || line.to === undefined) throw new Error('Incomplete legacy line');
      const a = resolve(line.from, line.fromType), b = resolve(line.to, line.toType);
      if (a.id !== line.from || b.id !== line.to) {
        Object.assign(result, { from: a.id, fromType: a.type, to: b.id, toType: b.type });
      }
    }
    return [id, result];
  }));
};
