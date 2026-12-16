import { pathActions } from './answerLayers.js';
import { answerPlan, digitLimits, type AnswerPlan } from './answerPlan';
import { inDomain, numberDomain, type NumberSpec } from '../constraints/helpers/numberDomain';
import { areaArrowKey, readAreaArrow } from './areaArrow';
import { validClusterSize } from '../constraints/helpers/clusterSize';
import type { VertexClue } from '../utils/vertexClueSymbols';
import { isVertexTool, validOutside, validVertex, vertexTools } from './vertexClues';
import type { Constraint } from './sets';
import type { BoundaryClue, PuzzleElements } from '../types';
import { boundaryClues, isBoundaryClue, isBoundaryTool } from './edgeClues';
import { isBlackSurface } from '../constraints/helpers/lattice';

const ranges = new Map<string, readonly [number, number?]>([
  ['number', [1]], ['number-zero', [0]], ['area-total', [0]], ['neighbor-count', [0, 8]], ['side-count', [0, 4]],
  ['wall-number', [0, 4]],
]);
const tokens = new Map([['question', '?'], ['one-plus', '1+']]);

export type FixedClue = 'white' | 'black' | 'gray' | 'sea' | 'unused';
export function fixedClue(value: unknown): value is FixedClue {
  return value === 'white' || value === 'black' || value === 'gray' || value === 'sea' || value === 'unused';
}

export const grayClueColor = '#d4d4d4';

export function fixedAppearance(clue: FixedClue) {
  if (clue === 'unused') return { symbolType: 'line-d2', color: '#000000' };
  if (clue === 'white' || clue === 'black') {
    return { symbolType: clue === 'black' ? 'circle-filled' : 'circle', color: '#000000' };
  }
  return { color: clue === 'gray' ? grayClueColor : '#444444' };
}

export function fixedShade(value: unknown) {
  if (value === 'black' || value === 'sea') return 1;
  if (value === 'white' || value === 'gray') return 0;
}

export interface CellSample {
  h: number;
  w: number;
  cells: (string | number | null)[];
  borders?: number[];
  edgeClues?: (BoundaryClue | null)[];
  vertexClues?: (VertexClue | null)[];
  outside?: (number | null)[];
  clusterSize?: number;
}

/** Only installed, decomposed programs can supply a local editor. The host
 * compiles the input vocabulary; the worker compiles the complete rule set. */
export type ProgramBoardPlan = AnswerPlan & {
  clusterSize: boolean;
  number?: string;
  numeric?: NumberSpec;
  numberClues?: 'white' | 'fixed';
  region: boolean;
  typedEdges: boolean;
  areaArrow: boolean;
  fixed: FixedClue[];
  vertices: readonly VertexClue[];
  outside: boolean;
  marks: string[];
  sample?: CellSample;
}

export function boardPlan(constraints: readonly Constraint[], sample?: unknown): ProgramBoardPlan | undefined {
  const tools = constraints.flatMap(c => c.type === 'tool' ? [c.tool] : []);
  const numbers = tools.filter(t => ranges.has(t));
  const typedEdges = tools.some(isBoundaryTool);
  const region = tools.includes('region') || typedEdges;
  const fixed = tools.filter(fixedClue);
  const rules = constraints.flatMap(c => c.type === 'rule' ? [c.rule] : []);
  const regions = rules.filter(r => r.type === 'region');
  if (typedEdges !== regions.some(r => r.check === 'oneTile')) return;
  if (typedEdges && (tools.includes('region') || !boundaryClues.every(c => tools.includes('edge-' + c)) ||
      regions.some(r => r.check !== 'oneTile' && r.check !== 'uniform'))) return;
  const solution = answerPlan(constraints, tools, rules);
  if (!solution) return;
  const { answer } = solution;
  const clusterSize = rules.some(r => r.type === 'quota' && r.count === 'clusterSize');
  if (clusterSize && answer !== 'star') return;
  const areaArrow = tools.includes('clone-arrow');
  if (areaArrow !== regions.some(r => r.check === 'clonePair')) return;
  if (areaArrow && (answer !== 'shade' || !tools.includes('region') || numbers.length || fixed.length)) return;
  const whiteClues = rules.some(r => r.type === 'whiteClues');
  const cellPath = answer === 'path' && pathActions[solution.path].point === 'cell';
  const locksNumbers = areaArrow || answer === 'number' || cellPath;
  const numberClues = answer === 'shade' && whiteClues ? 'white' : locksNumbers ? 'fixed' : undefined;
  const vertices = vertexTools(tools, rules);
  const outside = tools.includes('outside-number-zero');
  if (!vertices || (outside && !rules.some(r => r.type === 'outsideShadeCount'))) return;
  if (fixed.some(mark => {
    if (mark === 'unused') return !cellPath;
    if (mark === 'gray') return !whiteClues;
    if (mark === 'sea') return !rules.some(r => r.type === 'islands' && r.target === 'white');
    return !rules.some(r => r.type === 'givenColors');
  })) return;
  if (tools.length !== new Set(tools).size || numbers.length > 1 ||
      (!numbers.length && ((!region && !fixed.length && !vertices.length && !outside) || tools.some(t => tokens.has(t)))) ||
      !tools.every(t => t === 'region' || t === 'clone-arrow' || isBoundaryTool(t) || ranges.has(t) || tokens.has(t) || fixedClue(t) || isVertexTool(t) || t === 'outside-number-zero') ||
      (numbers[0] === 'area-total' && !region)) return;
  const marks = tools.filter(t => tokens.has(t));
  const range = ranges.get(numbers[0]);
  const numeric = solution.answer === 'number' ? solution.digits : range && { min: range[0], max: range[1], marks: marks.map(key => tokens.get(key)!) };
  const plan: ProgramBoardPlan = { ...solution, clusterSize, region, typedEdges, areaArrow, fixed, vertices, outside,
    number: numbers[0], marks, numeric, numberClues };
  return { ...plan, sample: readSample(plan, sample) };
}

export function clueText(clue: number | string) {
  return typeof clue === 'number' ? String(clue) : tokens.get(clue);
}

export function requiresWhiteClue(plan: ProgramBoardPlan, value: CellSample['cells'][number]) {
  return plan.numberClues === 'white' &&
    (typeof value === 'number' || value === 'gray' || typeof value === 'string' && tokens.has(value));
}

function validClue(plan: ProgramBoardPlan, area: number, value: unknown) {
  if (plan.areaArrow) return !!readAreaArrow(value);
  if (fixedClue(value)) return plan.fixed.includes(value);
  if (typeof value === 'string') return plan.marks.includes(value);
  return typeof value === 'number' && !!plan.numeric && inDomain(numberDomain(plan.numeric, area), String(value));
}

function readSample(plan: ProgramBoardPlan, input: unknown): CellSample | undefined {
  if (!input || typeof input !== 'object') return;
  const { h, w, cells, borders, edgeClues, outside, vertexClues, clusterSize } = input as Partial<CellSample>;
  const fields = new Set(['h', 'w', 'cells']);
  if (plan.clusterSize) fields.add('clusterSize');
  if (plan.region) fields.add(plan.typedEdges ? 'edgeClues' : 'borders');
  if (plan.vertices.length) fields.add('vertexClues');
  if (plan.outside) fields.add('outside');
  if (!h || !w || ![h, w].every(n => Number.isInteger(n) && n >= 1 && n <= 50) ||
    Object.keys(input).some(k => !fields.has(k)) ||
    !Array.isArray(cells) || cells.length !== h*w ||
    !Array.from(cells).every(c => c === null || validClue(plan, h*w, c))) return;
  const sample: CellSample = { h, w, cells: [...cells] };
  if (plan.clusterSize) {
    if (clusterSize !== undefined && !validClusterSize(clusterSize)) return;
    sample.clusterSize = clusterSize ?? 1;
  }
  const shared = h * (w-1) + (h-1) * w;
  if (plan.typedEdges) {
    if (!Array.isArray(edgeClues) || edgeClues.length !== shared ||
        !Array.from(edgeClues).every(v => v === null || isBoundaryClue(v))) return;
    sample.edgeClues = [...edgeClues];
  } else if (plan.region) {
    if (!Array.isArray(borders) || borders.length !== shared ||
        !Array.from(borders).every(v => v === 0 || v === 1)) return;
    sample.borders = [...borders];
  }
  if (plan.outside) {
    if (!Array.isArray(outside) || outside.length !== 2 * (w + h) ||
      !Array.from(outside).every((v, i) => validOutside(h, w, i, v))) return;
    sample.outside = [...outside];
  }
  if (plan.vertices.length) {
    if (!Array.isArray(vertexClues) || vertexClues.length !== (h + 1) * (w + 1) ||
      !Array.from(vertexClues).every((v, i) => validVertex(plan.vertices, h, w, i, v))) return;
    sample.vertexClues = [...vertexClues];
  }
  if (plan.answer === 'number') {
    const limits = digitLimits(plan.digits, sample);
    if (cells.some((n, i) => typeof n === 'number' && n > limits[i])) return;
  }
  return sample;
}

export function onlyMarks(elements: PuzzleElements, keys: (keyof PuzzleElements)[]) {
  for (const [key, values] of Object.entries(elements)) {
    if (!keys.includes(key as keyof PuzzleElements) && values && Object.keys(values).length)
      throw Error('Unexpected marks on the rule board');
  }
}

export function validateBoardInput(plan: ProgramBoardPlan, problem: PuzzleElements, area: number) {
  const allowed: (keyof PuzzleElements)[] = ['numbers'];
  if (plan.typedEdges) allowed.push('lines');
  else if (plan.region) allowed.push('lines', 'walls', 'roomMap');
  if (plan.clusterSize) {
    allowed.push('ruleParameters');
    const parameters = problem.ruleParameters;
    if (parameters !== undefined && (!parameters || typeof parameters !== 'object' ||
        Object.keys(parameters).some(k => k !== 'clusterSize') || !validClusterSize(parameters.clusterSize)))
      throw Error('Invalid quota');
  }
  if (plan.outside) allowed.push('rowClues', 'colClues');
  if (plan.vertices.length) allowed.push('symbols');
  if (plan.fixed.length) allowed.push('symbols', 'surfaces');
  onlyMarks(problem, allowed);
  const painted = new Set<string>();
  for (const surface of Object.values(problem.surfaces)) {
    const gray = surface.color.toLowerCase() === grayClueColor && surface.displayMode !== 'dot';
    if (painted.has(surface.cellId) || !(gray && plan.fixed.includes('gray') ||
        isBlackSurface(surface) && plan.fixed.includes('sea'))) throw Error('Unknown fixed cell');
    painted.add(surface.cellId);
  }
  if (plan.region) for (const line of Object.values(problem.lines)) {
    if (plan.typedEdges ? !isBoundaryClue(line.boundaryClue) : line.boundaryClue !== undefined)
      throw Error('Unexpected boundary type');
    if (line.isFree || line.directed || (line.lineTarget !== 'edge' && line.lineTarget !== 'wall') ||
        (line.fromType && line.fromType !== 'vertex') || (line.toType && line.toType !== 'vertex'))
      throw Error('Unexpected line on a room border');
  }
  const placed = new Set<string>();
  const domain = plan.numeric && numberDomain(plan.numeric, area);
  for (const number of Object.values(problem.numbers)) {
    const { cellId, value, position } = number;
    if (placed.has(cellId) || position !== 'center') throw Error('Unexpected or overlapping clues');
    if (plan.areaArrow) areaArrowKey(number);
    else if (!domain || !inDomain(domain, value)) throw Error('Unsupported number or marker');
    placed.add(cellId);
  }
}
