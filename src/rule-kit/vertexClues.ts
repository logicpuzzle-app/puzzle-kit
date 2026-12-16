import type { GridConfig, PuzzleElements } from '../types';
import { getVertexIndexMap } from '../utils/gridUtils';
import { createGridReferenceMaps } from '../utils/referenceModeMigration';
import { readVertexSymbol, type VertexClue } from '../utils/vertexClueSymbols';
import type { PuzzleStore } from '../store/slices/types';
import type { RulePredicate } from './sets';

const rules = new Map([
  ['vertex-side-count', 'vertexCount'], ['vertex-white', 'cornerColors'],
  ['vertex-black', 'cornerColors'], ['vertex-checker', 'checkerMarks'],
]);

export function vertexTools(tools: string[], predicates: RulePredicate[]) {
  const ids = tools.filter(tool => rules.has(tool));
  if (!ids.every(tool => predicates.some(rule => rule.type === rules.get(tool)))) return;
  if (ids.includes('vertex-side-count')) return ids.length === 1 ? [0, 1, 2, 3, 4] as const : undefined;
  if (ids.includes('vertex-checker')) return ids.length === 1 ? ['checker'] as const : undefined;
  if (ids.length) return ids.length === 2 ? ['white', 'black'] as const : undefined;
  return [] as const;
}

export const isVertexTool = (tool: string) => rules.has(tool);

export function validVertex(values: readonly VertexClue[], h: number, w: number, slot: number, clue: unknown) {
  if (clue === null) return true;
  const r = Math.floor(slot / (w + 1)), c = slot % (w + 1);
  const inside = r > 0 && c > 0 && r < h && c < w;
  return values.some(v => v === clue) && (clue !== 'checker' || inside);
}

export function validOutside(h: number, w: number, slot: number, value: unknown) {
  if (value === null) return true;
  const limit = slot < w ? h : slot >= 2 * w + h ? w : -1;
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= limit;
}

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

export function projectVertexClues(grid: GridConfig, problem: PuzzleElements, values: readonly VertexClue[]) {
  const keys = vertexRows(grid).flat();
  const slots = new Map(keys.map((key, index) => [key, index]));
  const result = Array<VertexClue | null>(keys.length).fill(null);
  for (const sym of Object.values(problem.symbols)) {
    if (sym.pointType !== 'vertex') continue;
    const slot = slots.get(sym.cellId);
    const value = readVertexSymbol(sym.symbolType);
    if (slot === undefined || result[slot] !== null || value === undefined ||
      !validVertex(values, grid.rows, grid.cols, slot, value)) throw Error('Unexpected vertex clue');
    result[slot] = value;
  }
  return result;
}
