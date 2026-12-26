import { readOutsideSymbol } from '../constraints/helpers/outsideSymbol.js';
import { allowedSides, isOutsideSymbol, outsideLimit, outsidePositions, outsideMinimum, readOutsideSlot,
  type OutsideCount, type OutsideSymbol } from '../constraints/helpers/perimeter.js';
import { boundaryChoices, boundaryClues, type PairMode, type BoundaryClue } from '../types/boundaryClue.js';
import { interiorMark, type VertexClue } from '../utils/vertexClueSymbols.js';
import type { RulePredicate } from './sets.js';

// The rule catalog describes tools and ordered clue slots. Reading marks
// from a particular board is a separate step in edgeClues and vertexClues.
export const isBoundaryTool = (key: string) => boundaryClues.some(kind => key === 'edge-' + kind);
export function isBoundaryClue(value: unknown, mode?: PairMode): value is BoundaryClue {
  return boundaryChoices(mode).some(kind => value === kind);
}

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
  return values.some(v => v === clue && (!interiorMark(v) || inside));
}

export function validOutside(h: number, w: number, slot: number, value: unknown, kind: OutsideCount | OutsideSymbol = 'outside-number-zero') {
  const at = readOutsideSlot(h, w, slot);
  if (!at) return false;
  if (value === null) return true;
  if (!allowedSides(kind).includes(at.side) || at.index >= outsidePositions(kind, at.count)) return false;
  if (kind === 'question-count' && value === 'question') return true;
  if (isOutsideSymbol(kind)) return typeof value === 'string' && readOutsideSymbol(kind, value, at.length, at.side) === value;
  return typeof value === 'number' && Number.isInteger(value) &&
    value >= outsideMinimum(kind) && value <= outsideLimit(kind, at.length, at.count);
}
