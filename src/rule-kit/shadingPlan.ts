import type { Constraint } from './sets';
import type { PuzzleElements } from '../types';

const ranges = new Map<string, readonly [number, number?]>([
  ['number', [1]], ['number-zero', [0]], ['neighbor-count', [0, 8]], ['side-count', [0, 4]],
]);
const tokens = new Map([['question', '?'], ['one-plus', '1+']]);

export interface CellSample {
  h: number;
  w: number;
  cells: (string | number | null)[];
}

/** Only installed, decomposed programs can supply a local editor. The host
 * compiles the input vocabulary; the worker compiles the complete rule set. */
export interface ShadingPlan {
  number: string;
  marks: string[];
  sample?: CellSample;
}

export function shadingPlan(constraints: readonly Constraint[], sample?: unknown): ShadingPlan | undefined {
  const tools = constraints.flatMap(c => c.type === 'tool' ? [c.tool] : []);
  const numbers = tools.filter(t => ranges.has(t));
  if (numbers.length !== 1 || !tools.every(t => ranges.has(t) || tokens.has(t))) return;
  if (!constraints.some(c => c.type === 'rule') ||
      constraints.filter(c => c.type === 'output').length !== 1 ||
      constraints.filter(c => c.type === 'action').length !== 1) return;
  if (constraints.some(c => {
    switch (c.type) {
      case 'tool': case 'rule': return false;
      case 'action': return c.action !== 'shade';
      case 'output': return c.layer !== 'shade';
      default: return true;
    }
  })) return;
  const plan = { number: numbers[0], marks: tools.filter(t => tokens.has(t)) };
  return { ...plan, sample: readSample(plan, sample) };
}

export function clueText(clue: number | string) {
  return typeof clue === 'number' ? String(clue) : tokens.get(clue);
}

function validClue(plan: ShadingPlan, area: number, value: unknown) {
  if (typeof value === 'string') return plan.marks.includes(value);
  const [min, max = area] = ranges.get(plan.number)!;
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function readSample(plan: ShadingPlan, input: unknown): CellSample | undefined {
  if (!input || typeof input !== 'object') return;
  const { h, w, cells } = input as Partial<CellSample>;
  if (!h || !w || ![h, w].every(n => Number.isInteger(n) && n >= 1 && n <= 50) ||
    Object.keys(input).some(k => !['h', 'w', 'cells'].includes(k)) ||
    !Array.isArray(cells) || cells.length !== h*w ||
    !Array.from(cells).every(c => c === null || validClue(plan, h*w, c))) return;
  return { h, w, cells: [...cells] };
}

export function onlyMarks(elements: PuzzleElements, keys: (keyof PuzzleElements)[]) {
  for (const [key, values] of Object.entries(elements)) {
    if (!keys.includes(key as keyof PuzzleElements) && values && Object.keys(values).length)
      throw Error('Unexpected marks on the rule board');
  }
}

export function validateShadingInput(plan: ShadingPlan, problem: PuzzleElements, area: number) {
  onlyMarks(problem, ['numbers']);
  const placed = new Set<string>();
  for (const { cellId, value, position } of Object.values(problem.numbers)) {
    const mark = plan.marks.find(t => tokens.get(t) === value);
    const clue = mark ?? (/^(?:0|[1-9]\d*)$/.test(value) ? Number(value) : undefined);
    if (placed.has(cellId) || position !== 'center' || !validClue(plan, area, clue))
      throw Error('Unexpected or overlapping clues');
    placed.add(cellId);
  }
}
