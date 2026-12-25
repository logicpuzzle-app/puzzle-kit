import { faceTargets } from '../../constraints/helpers/faceMesh.js';
import { lattice } from '../../constraints/helpers/lattice';
import type { PolygonFormat } from '../../constraints/helpers/polygonBoards.js';
import type { GridConfig, PuzzleElements } from '../../types';
import type { GridTopology } from '../../utils/topology/types';
import type { PuzzleStore } from './types';

// The store resizes a rectangular backing grid. A surviving grid cell
// can now be padding, even on expansion. Only keep an annotation when
// the same polygon still occupies its site in the new layout.
export function faceRetention(format: PolygonFormat, state: PuzzleStore, grid: GridConfig, topology: GridTopology) {
  const referenceMode = state.useTopology ? 'topology' : 'grid';
  const before = faceTargets(format, lattice({ ...state, referenceMode }));
  const after = faceTargets(format, lattice({ ...state, grid, topology, referenceMode }));
  if (!before || !after) return;
  const visible = new Set(before.map(face => face.cellId));
  const survivors = new Set<string>();
  for (const face of after) {
    const old = before.find(p => p.row === face.row && p.col === face.col);
    if (old) {
      if (old.cellId !== face.cellId) return;
      survivors.add(face.cellId);
    } else if (visible.has(face.cellId)) return;
  }
  for (const layer of [state.puzzle.problem, state.puzzle.answer, ...state.trialStack]) {
    for (const records of [layer.numbers, layer.surfaces]) {
      if (Object.entries(records).some(([id, mark]) => id !== mark.id || !visible.has(mark.cellId))) return;
    }
  }
  return (layer: PuzzleElements): PuzzleElements => ({
    ...layer,
    numbers: Object.fromEntries(Object.entries(layer.numbers).filter(([, mark]) => survivors.has(mark.cellId))),
    surfaces: Object.fromEntries(Object.entries(layer.surfaces).filter(([, mark]) => survivors.has(mark.cellId))),
  });
}
