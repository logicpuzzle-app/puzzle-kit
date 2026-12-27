import type { GridConfig, Point } from '../../../types';
import { gridSample } from '../../../algorithms/runtime.js';
import type { CellDefinition, GridTopology } from '../types';
import { buildTopologyFromCells } from '../builder';

function petals(config: GridConfig, kind: 55 | 57): GridTopology {
  const { rows, cols, cellSize, outerPadding, disabledCells = [] } = config;
  const disabled = new Set(disabledCells);
  const defs: CellDefinition[] = [];
  const sides = kind === 55 ? 5 : 6;
  const stride = 4 + sides * 2;
  if (![rows, cols].every(n => Number.isSafeInteger(n) && n >= 0)) throw new RangeError('Invalid flower grid');
  let next = 0;
  for (let col = 0; col < cols; col++) {
    const records = gridSample(kind, 0, 0, cellSize, [cols, rows, outerPadding, col, 0, 0, 0, 0], 'records');
    if (!records || records.length !== rows * 6 * stride) throw new RangeError('Invalid or unavailable flower grid');
    for (let i = 0; i < records.length; i += stride) {
      const row = records[i], petal = records[i+1];
      if (!Number.isInteger(row) || row < 0 || row >= rows || !Number.isInteger(petal) ||
          petal < 0 || petal >= 6 || row * 6 + petal !== i / stride) {
        throw new RangeError('Malformed flower petal');
      }
      // Allocate once, in column-major order, *before* applying exclusions.
      // Existing documents with a saved graph retain their own references.
      const id = `cell-${next++}`;
      if (disabled.has(id)) continue;
      const center = { x: records[i+2], y: records[i+3] };
      const vertices: Point[] = [];
      for (let j = i+4; j < i+stride; j += 2) vertices.push({ x: records[j], y: records[j+1] });
      defs.push({ id, row, col, center, vertices });
    }
  }
  const board = buildTopologyFromCells(defs, config);
  for (const cell of board.cells.values()) {
    if (new Set(cell.boundaryVertices).size !== sides) throw new RangeError('Collapsed flower petal');
  }
  return board;
}

/** The dual of the snub trihexagonal tiling. */
export function floretPentagonalGridToTopology(config: GridConfig): GridTopology {
  return petals(config, 55);
}

/** Preserve the six-sided relief of pre-snapshot files when opening them. */
export function restoreLegacyFloret(config: GridConfig): GridTopology {
  return petals(config, 57);
}
