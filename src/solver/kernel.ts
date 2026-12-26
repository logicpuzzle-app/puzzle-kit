import { algorithm } from '../algorithms/runtime.js';
import { slots } from '../algorithms/slots.js';
import { partitionRooms } from '../constraints/helpers/rooms';
import { blackCells, lattice, type Lattice } from '../constraints/helpers/lattice';
import { rays } from '../constraints/helpers/rays.js';
import { createEmptyElements } from '../store/slices/elements/state';
import type { GridConfig, PuzzleElements } from '../types';
import { mergeDirectionalCluesIntoNumbersForLayer } from '../utils/legacyDirectionalClues';
import { solverSlots } from './gridSlots';
import { unsupportedNurikabeClue } from './nurikabeClues';
import { hasBuiltInSolver, type BuiltIn } from './solverKit';
import type { SolverAdapter, SolveResult, SolverStatus } from './types';

interface Output {
  status: Exclude<SolverStatus, 'error'>;
  shaded: number[];
  lines: number[];
}

function invalid(): never {
  throw new Error('Invalid or unsupported puzzle input');
}

// Accept only inputs covered by the selected preset. Discarding a given
// (for example, a fixed path or an extra wall) changes the solution count.
const layers = {
  mashu: ['symbols'], slither: ['numbers'], yajilin: ['numbers', 'surfaces'],
  heyawake: ['numbers', 'lines', 'walls', 'roomMap'], nurikabe: ['numbers', 'surfaces'],
  nurimisaki: ['numbers'],
} satisfies Record<BuiltIn, (keyof PuzzleElements)[]>;

function checkLayers(pid: BuiltIn, problem: PuzzleElements) {
  const allowed: readonly string[] = layers[pid];
  for (const [key, items] of Object.entries(problem)) {
    if (items && Object.keys(items).length && !allowed.includes(key)) invalid();
  }
  for (const row of [problem.surfaces, problem.symbols, problem.numbers, problem.walls, problem.lines]) {
    for (const record of Object.values(row)) if (record.layer !== 'problem') invalid();
  }
  for (const line of Object.values(problem.lines)) {
    if (line.lineTarget !== 'edge' && line.lineTarget !== 'wall' && (line.lineTarget || line.edgeId === undefined)) invalid();
  }
}

function readClue(value: string) {
  if (['?', '？', '-2'].includes(value)) return -1;
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) invalid();
  return Number(value);
}

interface Board {
  grid: GridConfig;
  b: Lattice;
  problem: PuzzleElements;
  ids: string[];
  index: (id: string) => number;
}

function view(grid: GridConfig, problem: PuzzleElements): Board {
  if (!Number.isInteger(grid.rows) || !Number.isInteger(grid.cols) || grid.rows < 1 || grid.cols < 1 ||
      grid.rows * grid.cols > 4096 || grid.gridType !== 'square') invalid();
  const b = lattice({ grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' });
  if (!b || b.cells.size !== grid.rows * grid.cols) invalid();
  const scope = slots(b.rows.flat());
  if (!scope || scope.ids.length !== b.cells.size) invalid();
  return { grid, problem, b, ids: scope.ids, index: id => scope.byId.get(id) ?? invalid() };
}

function input(pid: BuiltIn, { grid, b, problem, index }: Board) {
  checkLayers(pid, problem);
  const labels = new Map<number, number>();
  const arrows: number[][] = [];
  const pearls: number[][] = [];
  for (const clue of Object.values(problem.numbers)) {
    const i = index(clue.cellId);
    if (labels.has(i) || clue.position !== 'center' || clue.angle != null ||
        (pid !== 'yajilin' && clue.direction)) invalid();
    const n = readClue(clue.value);
    labels.set(i, n);
    if (pid === 'yajilin') {
      const dir = clue.direction ?? 0;
      const ray = rays[dir];
      if (!Number.isInteger(dir) || !ray || clue.angle != null) invalid();
      arrows.push([i, n, ray.dr, ray.dc]);
    }
  }
  for (const s of Object.values(problem.symbols)) {
    if (s.pointType && s.pointType !== 'cell') invalid();
    const i = index(s.cellId);
    if (pid === 'mashu') {
      if (['circle-shade', 'circle-filled'].includes(s.symbolType)) pearls.push([i, 2]);
      else if (['circle', 'circle-unshade', 'circle-empty'].includes(s.symbolType)) pearls.push([i, 1]);
      else invalid();
    } else invalid();
  }
  const fixed = blackCells(b, problem);
  if (!fixed || fixed.size !== Object.keys(problem.surfaces).length) invalid();
  switch (pid) {
    case 'slither': return { slither: { labels: [...labels] } };
    case 'mashu': return { mashu: { pearls } };
    case 'yajilin': return { yajilin: { arrows, unused: Array.from(fixed, index) } };
    case 'nurikabe': return { nurikabe: { labels: [...labels], fixed: Array.from(fixed, index) } };
    case 'nurimisaki': return { nurimisaki: { labels: [...labels] } };
    case 'heyawake': {
      const parts = partitionRooms({ grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' });
      if (!parts) invalid();
      return { heyawake: { labels: [...labels], rooms: Array.from(parts.rooms.values(), ids => ids.map(index)) } };
    }
  }
}

// Match the Rust segment order with a scoped table. Cell and vertex
// endpoints can share a spelling. They never share a lookup.
function segments(grid: GridConfig, vertex: boolean) {
  const slots = solverSlots(grid);
  const location = vertex ? slots.vertex : slots.cell;
  const h = grid.rows + Number(vertex), w = grid.cols + Number(vertex);
  const result = [];
  for (const [type, dr, dc] of [['h', 0, 1], ['v', 1, 0]] as const) {
    for (let r = 0; r < h - dr; r++) for (let c = 0; c < w - dc; c++) {
      const from = location(r, c), to = location(r + dr, c + dc);
      result.push(vertex
        ? { from, to, edgeId: slots.edge(type, r, c), lineTarget: 'edge' as const, fromType: 'vertex' as const, toType: 'vertex' as const }
        : { from, to, lineTarget: 'cell' as const, fromType: 'cell' as const, toType: 'cell' as const });
    }
  }
  return result;
}

function restore(pid: BuiltIn, board: Board, result: Output): PuzzleElements {
  const answer = createEmptyElements();
  const lines = result.lines.length ? segments(board.grid, pid === 'slither') : [];
  for (const [k, slot] of result.lines.entries()) {
    const ref = lines[slot];
    if (!ref) invalid();
    const id = 'line-' + (k + 1);
    answer.lines[id] = { ...ref, id, color: '#22C55E', style: 'solid', thickness: 'normal', layer: 'answer' };
  }
  for (const [k, slot] of result.shaded.entries()) {
    const id = 'surface-' + (k + 1);
    const cellId = board.ids[slot] ?? invalid();
    // Nurimisaki uses the restricted palette shared with its validator.
    answer.surfaces[id] = { id, cellId, color: pid === 'nurimisaki' ? '#444444' : '#374151', layer: 'answer' };
  }
  return answer;
}

/** One entry point for the Worker and the public adapter registry. */
export function solveBuiltIn(pid: string, grid: GridConfig, source: PuzzleElements, limit?: number): SolveResult {
  const start = performance.now();
  const elapsed = () => performance.now() - start;
  try {
    if (!hasBuiltInSolver(pid)) throw new Error('Puzzle solver unavailable');
    const problem = mergeDirectionalCluesIntoNumbersForLayer(source);
    if (pid === 'nurikabe') {
      const unsupported = unsupportedNurikabeClue(problem);
      if (unsupported) return unsupported;
    }
    const board = view(grid, problem);
    const puzzle = input(pid, board);
    const result = algorithm<Output>({ solve: { height: grid.rows, width: grid.cols, puzzle, limit } });
    if (!result) invalid();
    const { status } = result;
    if (status === 'unsolvable') return { success: false, status, solutionCount: 0, time: elapsed() };
    const answer = restore(pid, board, result);
    if (status === 'solved') return { success: true, status, answer, solutionCount: 1, time: elapsed() };
    return { success: false, status, partialAnswer: answer, time: elapsed() };
  } catch (e) {
    return { success: false, status: 'error', error: e instanceof Error ? e.message : 'Unknown error', time: elapsed() };
  }
}

export function adapter(pid: BuiltIn): SolverAdapter {
  return {
    pid,
    async solve(grid, problem) { return solveBuiltIn(pid, grid, problem); },
    async checkUniqueness(grid, problem) {
      const result = solveBuiltIn(pid, grid, problem);
      if (result.status === 'multiple') return 2;
      if (result.solutionCount !== undefined) return result.solutionCount;
      throw new Error(result.error ?? 'Uniqueness undetermined');
    },
  };
}
