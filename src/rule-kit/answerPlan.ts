import { matchingOutputs, pathActions, type PathLayer } from './answerLayers.js';
import type { NumberSpec } from '../constraints/helpers/numberSpec.js';
import type { Constraint, RulePredicate } from './sets.js';

export type AnswerPlan =
  | { answer: 'shade' | 'star' }
  | { answer: 'number'; digits: NumberSpec }
  | { answer: 'path'; path: Exclude<PathLayer, 'line'>; shade?: never }
  | { answer: 'path'; path: 'line'; shade?: true };

export const starSymbols = { star: 'star-filled', cross: 'cross' } as const;

const cellMarks = { shade: 'surfaces', star: 'symbols', number: 'numbers' } as const;
export type CellMarks = typeof cellMarks[keyof typeof cellMarks];
type AnswerInputs =
  | { cells: CellMarks; path?: never }
  | { cells?: 'surfaces'; path: PathLayer };

/** Both the palette and the checker must use the same fields. Stars and ink
 * share a worker output, but have different board marks. */
export function answerInputs(plan: AnswerPlan): AnswerInputs {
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
  if (actions.length === 2 && actions.includes('shade') && actions.includes(pathActions.line.action) &&
      shadedLoopTools(tools, rules))
    return { answer: 'path', path: 'line', shade: true };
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

/** Work only in the external sample/solver format here. Its border slots
 * enumerate horizontal pairs before vertical pairs. No Kit IDs enter it. */
export function digitLimits(spec: NumberSpec, { h, w, borders }: { h: number; w: number; borders?: number[] }): number[] {
  const size = h * w;
  if (spec.limit !== 'roomSize') return Array(size).fill(spec.max ?? Math.max(h, w));
  const across = h * (w - 1);
  if (!borders || borders.length !== across + (h - 1) * w) throw Error('Missing room borders');
  const links: number[][] = Array.from({ length: size }, () => []);
  const join = (i: number, j: number) => { links[i].push(j); links[j].push(i); };
  for (let i = 0; i < size; i++) {
    const r = Math.floor(i / w), c = i % w;
    if (c + 1 < w && !borders[r * (w - 1) + c]) join(i, i + 1);
    if (r + 1 < h && !borders[across + i]) join(i, i + w);
  }
  const limits = Array<number>(size).fill(0);
  for (let i = 0; i < size; i++) {
    if (limits[i]) continue;
    const room = new Set([i]);
    for (const slot of room) for (const next of links[slot]) room.add(next);
    for (const slot of room) limits[slot] = room.size;
  }
  return limits;
}
