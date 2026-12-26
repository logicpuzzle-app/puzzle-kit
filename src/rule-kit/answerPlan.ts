import type { TileKind } from '../constraints/helpers/answerTiles.js';
import { valueReadings, type ValueReading } from './valueReadings.js';
import { orderedAdjacencies, sampleRooms, slotRows } from './rooms.js';
import { sectionLimits } from '../constraints/helpers/sectionLimits.js';
import { matchingOutputs, pathActions, type PathLayer } from './answerLayers.js';
import { districtRankLimit, gridDigitMax, type NumberSpec } from '../constraints/helpers/numberSpec.js';
import type { Constraint, RulePredicate } from './sets.js';

export type AnswerPlan =
  | { answer: 'shade' | 'star' | 'arrows' }
  | { answer: 'tiles'; tile: TileKind }
  | { answer: 'number'; digits: NumberSpec }
  | { answer: 'path'; path: Exclude<PathLayer, 'line'>; shade?: never }
  | { answer: 'path'; path: 'line'; shade?: true };

export const starSymbols = { star: 'star-filled', cross: 'cross' } as const;

const cellMarks = { tiles: 'symbols', arrows: 'symbols', shade: 'surfaces', star: 'symbols', number: 'numbers' } as const;
export type CellMarks = typeof cellMarks[keyof typeof cellMarks];
type AnswerInputs =
  | { cells: CellMarks; path?: never }
  | { cells?: 'surfaces'; path: PathLayer };

/** Both the palette and the checker must use the same fields. Stars and ink
 * share a worker output, but have different board marks. */
export function answerInputs(plan: AnswerPlan & { valueReading?: ValueReading }): AnswerInputs {
  if (plan.valueReading) return { cells: valueReadings[plan.valueReading].marks };
  if (plan.answer !== 'path') return { cells: cellMarks[plan.answer] };
  return plan.shade ? { path: plan.path, cells: cellMarks.shade } : { path: plan.path };
}

function countTool(neighbors: RulePredicate['neighbors']) {
  if (neighbors === 'eight') return 'neighbor-count';
  if (neighbors === 'orthogonal') return 'side-count';
}

function shadedLoopTools(tools: string[], rules: RulePredicate[]) {
  const visits = rules.filter(r => r.type === 'visit');
  if (visits.length !== 1 || visits[0].cells !== 'unshaded') return false;
  const clues = rules.filter(r => r.type === 'neighborCount' || r.type === 'outsideShadeCount');
  if (clues.length !== 1 || !rules.every(r => r === visits[0] || r === clues[0] ||
      r.type === 'separate' && r.neighbors === 'orthogonal' || r.type === 'square' && r.color === 'black')) return false;
  if (clues[0].type === 'outsideShadeCount') return tools.length === 1 && tools[0] === 'outside-number-zero';
  const clue = countTool(clues[0].neighbors);
  return !!clue && tools.includes(clue) && tools.every(t => t === clue || t === 'question' || t === 'unused');
}

function cellLoopTools(tools: string[], rules: RulePredicate[]) {
  if (rules.length === 1 && rules[0].type === 'islands' && rules[0].target === 'unvisited') {
    return tools.includes('number') && tools.every(t => ['number', 'question', 'unused'].includes(t));
  }
  if (rules.length !== 2 || !rules.some(r => r.type === 'visit' && r.cells === 'avoidClues')) return false;
  const count = rules.find(r => r.type === 'visitCount');
  const clue = count && countTool(count.neighbors);
  return !!clue && tools.includes(clue) && tools.every(t => t === clue || t === 'unused');
}

function rectangleTools(tools: string[], rules: RulePredicate[]) {
  if (rules.length !== 1 || rules[0].type !== 'rectangleClue') return false;
  switch (rules[0].measure) {
    case 'sides': return tools.includes('wall-number') && tools.every(t => t === 'wall-number' || t === 'question');
    case 'area': return tools.length === 1 && tools.includes('number');
    default: return false;
  }
}

function digitSpec(rules: RulePredicate[], tools: string[]): NumberSpec | undefined {
  const ranges = rules.filter(r => r.type === 'numberRange');
  if (ranges.length !== 1 || !tools.includes('number') || tools.some(t => t !== 'number' && t !== 'region') ||
      !rules.every(r => ['numberRange', 'allDifferent', 'differentNeighbors'].includes(r.type))) return;
  const { max } = ranges[0];
  if (!tools.includes('region') && (max === 'roomSize' || rules.some(r =>
    r.type === 'allDifferent' && Array.isArray(r.groups) && r.groups.includes('room')))) return;
  if (max === 'roomSize' || max === 'longSide') return { min: 1, limit: max, marks: [] };
  if (typeof max === 'number' && Number.isInteger(max) && max >= 1 && max <= 50 * 50)
    return { min: 1, max, marks: [] };
}

/** A tool declares what the author places. Only the action and its matching
 * output tell us what to accept from the player and how to read the result. */
export function answerPlan(constraints: readonly Constraint[], tools: string[], rules: RulePredicate[]): AnswerPlan | undefined {
  const actions = constraints.flatMap(c => c.type === 'action' ? [c.action] : []);
  const layers = constraints.flatMap(c => c.type === 'output' ? [c.layer] : []);
  if (!rules.length || !matchingOutputs(actions, layers) ||
      actions.length + layers.length + tools.length + rules.length !== constraints.length) return;
  if (actions.length === 2 && actions.includes('shade')) {
    const annotated = rules.some(r => r.type === 'tapaBoard') && rules.some(r => r.type === 'annotation');
    if (annotated && actions.includes('cellValue')) return { answer: 'shade' };
    if (annotated && actions.includes('cellLine') || actions.includes(pathActions.line.action) && shadedLoopTools(tools, rules))
      return { answer: 'path', path: 'line', shade: true };
  }
  if (actions.length !== 1) return;
  const [answer] = actions;
  if (answer === pathActions.line.action && cellLoopTools(tools, rules))
    return { answer: 'path', path: 'line' };
  if (rules.some(r => r.type === 'visitCount' || r.type === 'visit' || (r.type === 'islands' && r.target === 'unvisited'))) return;
  const vertexCounts = rules.filter(r => r.type === 'sideCount' || r.type === 'turnCount');
  if (vertexCounts.length) {
    if (answer === pathActions.vertexLine.action && vertexCounts.length === rules.length &&
        tools.length === 1 && tools[0] === 'side-count') return { answer: 'path', path: 'vertexLine' };
    return;
  }
  if (answer === pathActions.border.action && rectangleTools(tools, rules))
    return { answer: 'path', path: 'border' };
  if (tools.includes('wall-number') || rules.some(r => r.type === 'rectangleClue')) return;
  if (answer === 'number') {
    const digits = digitSpec(rules, tools);
    if (digits) return { answer, digits };
  }
  if ((answer === 'shade' || answer === 'star') &&
      !rules.some(r => ['numberRange', 'allDifferent', 'differentNeighbors'].includes(r.type))) return { answer };
}

/** Solver slots only. Borders enumerate horizontal pairs before vertical pairs. */
export function sectionGrid({ h, w, borders }: { h: number; w: number; borders?: number[] }) {
  const rows = slotRows(h, w);
  const pairs = orderedAdjacencies(rows);
  if (!borders || borders.length !== pairs.length) throw Error('Missing section walls');
  // Both the lookup and the scan run from left to right and top to bottom.
  const walls = rows.flat().map(() => new Set<number>());
  pairs.forEach(([a, b], i) => {
    if (borders[i] === 1) walls[a].add(b);
    else if (borders[i] !== 0) throw Error('Invalid section wall');
  });
  return { rows, blocked: (a: number, b: number) => walls[a].has(b) };
}

export function digitLimits(spec: NumberSpec, { h, w, borders, cells }: {
  h: number; w: number; borders?: number[]; cells?: readonly unknown[];
}): number[] {
  const size = h * w;
  if (spec.limit === 'activeCells') {
    if (cells?.length !== size) throw Error('Missing playable cells');
    const active = cells.filter(c => c !== 'unused').length;
    return cells.map(c => c === 'unused' ? 0 : active);
  }
  if (spec.limit === 'sectionLength') {
    const { rows, blocked } = sectionGrid({ h, w, borders });
    const limits = sectionLimits(rows, blocked);
    return rows.flat().map(slot => limits.get(slot)!);
  }
  if (spec.limit !== 'roomSize' && spec.limit !== 'activeRoomSize' && spec.limit !== 'districtRank') {
    const max = spec.limit ? gridDigitMax(spec, h, w) : spec.max ?? Math.max(h, w);
    return Array.from({ length: size }, (_, i) => cells?.[i] === 'unused' ? 0 : max);
  }
  let excluded: Set<number> | undefined;
  if (spec.limit === 'activeRoomSize') {
    if (cells?.length !== size) throw Error('Missing room cells');
    excluded = new Set(cells.flatMap((c, i) => c === 'unused' ? [i] : []));
  }
  const limits = Array<number>(size).fill(0);
  for (const room of sampleRooms(h, w, borders, false, excluded)) {
    const max = spec.limit === 'districtRank' ? districtRankLimit(room.length) : room.length;
    // A printed cross occupies its room but is never a writable site.
    for (const slot of room) if (cells?.[slot] !== 'unused') limits[slot] = max;
  }
  return limits;
}
