import type { GridConfig, PuzzleElements } from '../types';
import { readVertexSymbol, type VertexClue } from '../utils/vertexClueSymbols';
import { vertexRows } from '../constraints/helpers/vertexRows';
import { validVertex } from './cluePlan.js';

export { vertexRows };

export function projectVertexClues(grid: GridConfig, problem: PuzzleElements, values: readonly VertexClue[]) {
  const keys = vertexRows(grid).flat();
  const slots = new Map(keys.map((key, index) => [key, index]));
  const result = Array<VertexClue | null>(keys.length).fill(null);
  for (const [id, sym] of Object.entries(problem.symbols)) {
    if (sym.pointType !== 'vertex') continue;
    const slot = slots.get(sym.cellId);
    const value = readVertexSymbol(sym.symbolType);
    if (sym.id !== id || sym.layer !== 'problem' || slot === undefined || result[slot] !== null || value === undefined ||
      !validVertex(values, grid.rows, grid.cols, slot, value)) throw Error('Unexpected vertex clue');
    result[slot] = value;
  }
  return result;
}
