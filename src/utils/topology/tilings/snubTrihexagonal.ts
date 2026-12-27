import type { GridConfig, Point } from '../../../types';
import { gridSample } from '../../../algorithms/runtime.js';
import type { CellDefinition, GridTopology } from '../types';
import { buildTopologyFromCells } from '../builder';

// Only the board generator allocates IDs. A slot is local to a lattice
// period and never obtained by inspecting an existing board reference.
const faceNames = [
  'hex', 'tri1-right', 'tri2-right', 'tri1-bottom-right', 'tri2-bottom-right',
  'tri1-bottom-left', 'tri2-bottom-left', 'gap-below', 'gap-above',
];

function snub(config: GridConfig, kind: 54 | 56): GridTopology {
  const { rows, cols, cellSize, outerPadding, disabledCells = [] } = config;
  const disabled = new Set(disabledCells);
  const defs: CellDefinition[] = [];
  if (![rows, cols].every(n => Number.isSafeInteger(n) && n >= 0)) throw new RangeError('Invalid snub grid');
  for (let row = 0; row < rows; row++) {
    const records = gridSample(kind, 0, 0, cellSize, [cols, rows, outerPadding, row, 0, 0, 0, 0], 'records');
    if (!records) throw new RangeError('Invalid or unavailable snub grid');
    let previous = -1;
    for (let i = 0; i < records.length;) {
      const col = records[i++], slot = records[i++];
      const ordinal = col * faceNames.length + slot;
      const count = slot === 0 ? 6 : 3;
      if (!Number.isInteger(col) || col < 0 || col >= cols || !Number.isInteger(slot) || slot < 0 ||
          slot >= faceNames.length || ordinal <= previous || i + 2 + 2 * count > records.length) {
        throw new RangeError('Malformed snub face');
      }
      previous = ordinal;
      const center = { x: records[i++], y: records[i++] };
      const vertices: Point[] = [];
      for (let j = 0; j < count; j++) vertices.push({ x: records[i++], y: records[i++] });
      const id = `${faceNames[slot]}-${row}-${col}`;
      if (!disabled.has(id)) defs.push({ id, row, col, center, vertices });
    }
  }
  const board = buildTopologyFromCells(defs, config);
  for (const cell of board.cells.values()) {
    if (new Set(cell.boundaryVertices).size !== cell.boundaryVertices.length) {
      throw new RangeError('Collapsed snub face');
    }
  }
  return board;
}

export function snubTrihexagonalGridToTopology(config: GridConfig): GridTopology {
  return snub(config, 54);
}

/** Used only when opening a pre-snapshot file. Keep its original faces. */
export function restoreLegacySnub(config: GridConfig): GridTopology {
  return snub(config, 56);
}
