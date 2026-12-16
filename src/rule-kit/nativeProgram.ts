import { digitLimits } from './answerPlan';
import { areaArrowKey } from './areaArrow';
import { isBoundaryTool, projectBoundaryClues } from './edgeClues';
import type { BoundaryClue, GridConfig, PuzzleElements } from '../types';
import type { SolveResult } from '../solver/types';
import { createEmptyElements } from '../store/slices/elements/state';
import { generateId } from '../utils/idGenerator';
import { isVertexTool, projectVertexClues, vertexRows } from './vertexClues';
import { arrowCounts } from '../constraints/helpers/arrowCounts';
import { lattice, cellLabels, blackCells, borders, pair } from '../constraints/helpers/lattice';
import type { LitsEdge } from '../constraints/helpers/litsBorders';
import { numberRooms } from '../constraints/helpers/numberRooms';
import { getLitsMappedRooms } from '../constraints/helpers/lits';
import { outsideClues, ringClues } from '../constraints/helpers/runClues';
import { fixedShade, grayClueColor, boardPlan, requiresWhiteClue, validateBoardInput } from './boardPlan';
import type { Constraint } from './sets';

type Clue = string | number | null;
type Edge = [string, string];
export type ProgramProblem = {
  h: number; w: number; cells: Clue[];
  borders?: number[]; outside?: Clue[]; vertexClues?: Clue[];
  clusterSize?: number;
  edgeClues?: (BoundaryClue | null)[];
};
type NativeLayer = 'line' | 'shade' | 'border' | 'value' | 'vertexLine';
const layers = new Set(['line', 'shade', 'border', 'value', 'vertexLine']);
const numeric = new Set(['number', 'number-zero', 'neighbor-count', 'ingredient-number', 'area-total', 'side-count', 'wall-number', 'bridge-count']);
const inputs = new Set([...numeric, 'region', 'one-plus', 'circle', 'white', 'black', 'wall', 'sea', 'gray', 'unused', 'question',
  'arrow-number', 'clone-arrow', 'ring-runs', 'outside-sum', 'outside-runs', 'outside-number-zero', 'split-counts']);

function requireBoard<T>(value: T | null | undefined): T {
  if (value == null) throw Error('Invalid or unresolved puzzle geometry or clue');
  return value;
}

export function nativeShape(constraints: readonly Constraint[]) {
  const tools = new Set<string>(), outputs = new Set<NativeLayer>();
  let numberedRooms = false;
  for (const c of constraints) {
    if (c.type === 'tool') {
      if (!inputs.has(c.tool) && !isVertexTool(c.tool) && !isBoundaryTool(c.tool)) return null;
      tools.add(c.tool);
    } else if (c.type === 'output') {
      if (!layers.has(c.layer)) return null;
      outputs.add(c.layer as NativeLayer);
    } else if (c.type === 'rule' && c.rule.type === 'numberRange' && c.rule.max === 'sudoku') {
      numberedRooms = true;
    }
  }
  return outputs.size ? { tools, outputs, numberedRooms } : null;
}

// The solver numbers slots in two passes, horizontal adjacencies first. The
// ordered keys exist solely for this request. No slot is ever used as an ID.
export function orderedAdjacencies(rows: string[][]): Edge[] {
  const edges: Edge[] = [];
  for (const row of rows) for (let c = 1; c < row.length; c++) edges.push([row[c-1], row[c]]);
  for (let r = 1; r < rows.length; r++) rows[r].forEach((id, c) => edges.push([rows[r-1][c], id]));
  return edges;
}

function bridgeSegments(rows: string[][], labels: Map<string, string>) {
  const result: Edge[][] = [];
  rows.forEach((row, r) => row.forEach((id, c) => {
    if (!labels.has(id)) return;
    for (const [dr, dc] of [[0, 1], [1, 0]]) {
      const path: Edge[] = [];
      for (let y = r+dr, x = c+dc; y < rows.length && x < row.length; y += dr, x += dc) {
        const next = rows[y][x];
        path.push([rows[y-dr][x-dc], next]);
        if (labels.has(next)) { result.push(path); break; }
      }
    }
  }));
  return result;
}

/** The solver enumerates all vertex adjacencies, including the frame. */
export function vertexLines(grid: GridConfig, edges: Iterable<LitsEdge>, session?: Parameters<typeof vertexRows>[1]) {
  const rows = vertexRows(grid, session);
  const byKey = new Map(Array.from(edges, edge => [pair(edge.from, edge.to), edge]));
  return orderedAdjacencies(rows).map(([a, b]) => requireBoard(byKey.get(pair(a, b))));
}

/** This boundary accepts only the explicit Grid projection from solverBoard.
 * Use its matching result() method to restore Topology references. */
export function prepareRuleBoard(constraints: readonly Constraint[], grid: GridConfig, problem: PuzzleElements) {
  const { tools, outputs, numberedRooms } = requireBoard(nativeShape(constraints));
  const ctx = { grid, topology: null, referenceMode: 'grid' as const, puzzle: { problem, answer: createEmptyElements() } };
  const b = requireBoard(lattice(ctx));
  const { h, w, rows } = b;
  if (rows.some(row => row.length !== w) || b.cells.size !== h * w) throw Error('Incomplete rectangular board');
  const plan = boardPlan(constraints);
  if (plan) validateBoardInput(plan, problem, w*h);
  const keys = rows.flat(), pairs = orderedAdjacencies(rows);
  const edges = requireBoard(borders(ctx, b, problem));
  const labels = requireBoard(cellLabels(b, problem)), black = requireBoard(blackCells(b, problem));
  const marks = new Map<string, Clue>();
  function mark(id: string, clue: Clue) {
    if (!b.cells.has(id) || marks.has(id)) throw Error('Conflicting clue');
    marks.set(id, clue);
  }
  if (tools.has('clone-arrow')) {
    if (!plan?.areaArrow) throw Error('Unsupported area arrow tools');
    for (const clue of Object.values(problem.numbers)) mark(clue.cellId, areaArrowKey(clue));
  } else if (tools.has('ring-runs')) {
    for (const [id, run] of requireBoard(ringClues(b, labels, problem))) mark(id, 'seq:' + run.join(','));
  } else if (tools.has('arrow-number')) {
    for (const [id, { ray, value }] of requireBoard(arrowCounts(b, problem))) {
      if (!ray.name || value === '?') throw Error('Incomplete arrow');
      mark(id, ray.name + ':' + value);
    }
  } else {
    const number = Array.from(tools).some(tool => numeric.has(tool));
    for (const [id, value] of labels) {
      if (value === '1+' && tools.has('one-plus')) mark(id, 'one-plus');
      else if (value === '?' && tools.has('question')) mark(id, 'question');
      else if ((value === '○' || value === '?') && tools.has('circle')) mark(id, 'circle');
      else if (number && /^(?:0|[1-9]\d*)$/.test(value) && Number(value) <= 65535) mark(id, Number(value));
      else throw Error('Unsupported number');
    }
  }
  for (const symbol of Object.values(problem.symbols)) {
    if (symbol.pointType === 'vertex' && plan?.vertices.length) continue;
    if (symbol.pointType && symbol.pointType !== 'cell') throw Error('Unsupported symbol target');
    const light = ['circle', 'circle-empty', 'circle-unshade'].includes(symbol.symbolType);
    const dark = ['circle-filled', 'circle-shade'].includes(symbol.symbolType);
    if (symbol.symbolType === 'line-d2' && symbol.pointType === 'cell' && plan?.fixed.includes('unused')) mark(symbol.cellId, 'unused');
    else if (light && tools.has('white')) mark(symbol.cellId, 'white');
    else if (dark && tools.has('black')) mark(symbol.cellId, 'black');
    else if (light && tools.has('circle')) mark(symbol.cellId, 'circle');
    else throw Error('Unsupported symbol');
  }
  if (plan?.fixed.includes('gray')) for (const s of Object.values(problem.surfaces)) {
    if (s.color.toLowerCase() === grayClueColor) mark(s.cellId, 'gray');
  }
  for (const id of black) {
    if (tools.has('wall')) {
      if (!labels.has(id)) mark(id, 'wall');
    } else if (tools.has('sea')) mark(id, 'sea');
    else if (tools.has('unused')) mark(id, 'unused');
    else throw Error('Unsupported fixed shading');
  }
  for (const { cellId, horizontal, vertical } of Object.values(problem.clueCells ?? {})) {
    if (!tools.has('split-counts') || [horizontal, vertical].some(n =>
        n != null && (!Number.isInteger(n) || n < 1 || n > 45))) throw Error('Invalid split sums');
    mark(cellId, horizontal == null && vertical == null ? 'unused' : `seq:${vertical ?? '?'},${horizontal ?? '?'}`);
  }
  const puzzle: ProgramProblem = { h, w, cells: keys.map(id => marks.get(id) ?? null) };
  if (plan?.clusterSize) puzzle.clusterSize = problem.ruleParameters?.clusterSize ?? 1;
  if (plan?.vertices.length) puzzle.vertexClues = projectVertexClues(grid, problem, plan.vertices);
  else if ([...tools].some(isVertexTool)) throw Error('Unsupported vertex tools');
  if (plan?.typedEdges) puzzle.edgeClues = projectBoundaryClues(problem, edges, pairs);
  else if ([...tools].some(isBoundaryTool)) throw Error('Unsupported boundary tools');
  else if (tools.has('region')) {
    const map = problem.roomMap;
    if (map && Object.keys(map).length) requireBoard(getLitsMappedRooms(ctx, b));
    const walls = numberedRooms ? requireBoard(numberRooms(ctx, b, black)).blocked : edges.blocked;
    puzzle.borders = pairs.map(([a, c]) => Number(walls.has(pair(a, c)) || !!map && map[a] !== map[c]));
  } else if (edges.blocked.size) throw Error('Unsupported room boundary');
  for (const kind of ['outside-sum', 'outside-runs', 'outside-number-zero'] as const) if (tools.has(kind)) {
    const outside = requireBoard(outsideClues(problem, kind, h, w));
    const rim = Array<Clue>(2 * (w+h)).fill(null);
    for (const [offset, clues] of [[0, outside.column], [2*w+h, outside.row]] as const) {
      for (const [index, run] of clues) {
        if (kind === 'outside-sum' && marks.has(offset ? rows[index][0] : rows[0][index])) throw Error('Blocked outside sum');
        if (kind === 'outside-number-zero' || run[0] !== 0) rim[offset + index] = kind === 'outside-runs' ? 'seq:' + run.join(',') : run[0];
      }
    }
    puzzle.outside = rim;
  }
  const limits = plan?.answer === 'number' ? digitLimits(plan.digits, puzzle) : undefined;
  if (limits && puzzle.cells.some((clue, i) => typeof clue === 'number' && clue > limits[i]))
    throw Error('Given exceeds its range');
  const routes = tools.has('bridge-count') ? bridgeSegments(rows, labels) : pairs.map(edge => [edge]);
  const perimeter = outputs.has('vertexLine') ? vertexLines(grid, edges.edges.values()) : [];
  const count = { line: routes.length, border: pairs.length, vertexLine: perimeter.length, shade: keys.length, value: keys.length };

  function result(data: unknown): SolveResult {
    const { status, facts, error } = data as { status?: string; facts?: Record<string, unknown>; error?: unknown };
    if (error || !facts || typeof facts !== 'object') throw Error('Invalid solver response');
    if (status === 'none') return { success: false, status: 'unsolvable', solutionCount: 0 };
    if (status !== 'unique' && status !== 'multiple') throw Error('Invalid solver status');
    const answer = createEmptyElements();
    function line(edge: LitsEdge, weight: number, cells?: Edge) {
      const id = generateId('l');
      const [from, to] = cells ?? [edge.from, edge.to];
      const kind = cells ? 'cell' : 'vertex';
      answer.lines[id] = { id, edgeId: edge.id, from, to, fromType: kind, toType: kind, lineTarget: cells ? 'cell' : 'edge',
        style: weight === 2 ? 'double' : 'solid', thickness: 'normal', layer: 'answer', color: '#00a000' };
    }
    for (const layer of outputs) {
      const values = facts[layer];
      if (!Array.isArray(values) || values.length !== count[layer]) throw Error('Invalid solution shape');
      const max = layer === 'value' ? 65535 : layer === 'line' && tools.has('bridge-count') ? 2 : 1;
      for (const [i, n] of values.entries()) {
        if (n === null && status === 'multiple') continue;
        if (!Number.isInteger(n) || n < 0 || n > max) throw Error('Invalid solution value');
        if (layer === 'value' && limits && (n < 1 || n > limits[i] ||
            puzzle.cells[i] !== null && n !== puzzle.cells[i])) throw Error('Invalid digit in solution');
        if (!n) continue;
        if (layer === 'shade' && plan && requiresWhiteClue(plan, puzzle.cells[i])) throw Error('Shaded white clue');
        const key = keys[i];
        if (layer === 'line') {
          for (const segment of routes[i]) line(requireBoard(edges.between.get(pair(...segment))), n, segment);
        } else if (layer === 'border') {
          if (!edges.blocked.has(pair(...pairs[i]))) line(requireBoard(edges.between.get(pair(...pairs[i]))), n);
        } else if (layer === 'vertexLine') {
          line(perimeter[i], n);
        } else if (layer === 'shade' && plan?.answer === 'star') {
          if (fixedShade(marks.get(key)) === 1) continue;
          const id = generateId('y');
          answer.symbols[id] = { id, cellId: key, pointType: 'cell', symbolType: 'star-filled', rotation: 0,
            size: 'large', layer: 'answer', color: '#00a000' };
        } else if (layer === 'shade' && tools.has('wall')) {
          const id = generateId('y');
          answer.symbols[id] = { id, cellId: key, pointType: 'cell', symbolType: 'circle', rotation: 0,
            size: 'large', layer: 'answer', color: '#00a000' };
        } else if (layer === 'shade' && !black.has(key) && !(plan && fixedShade(marks.get(key)) === 1)) {
          const id = generateId('s');
          answer.surfaces[id] = { id, cellId: key, color: '#444444', displayMode: 'fill', layer: 'answer' };
        } else if (layer === 'value' && typeof marks.get(key) !== 'number') {
          const id = generateId('n');
          answer.numbers[id] = { id, cellId: key, position: 'center', value: String(n), size: 'large', color: '#00a000', layer: 'answer' };
        }
      }
    }
    return status === 'unique' ? { success: true, status: 'solved', solutionCount: 1, answer }
      : { success: false, status: 'multiple', partialAnswer: answer };
  }
  return { plan, request: { op: 'analyze', constraints, puzzle }, result, limits };
}
