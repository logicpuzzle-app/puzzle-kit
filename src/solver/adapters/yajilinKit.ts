/**
 * Yajilin adapter backed by yajilin-kit.
 *
 * The existing `yajilin.ts` adapter drives solver-kit's YajilinSolver. This one wires up
 * yajilin-kit instead, which brings three things solver-kit does not offer here: a sound
 * uniqueness decision, a difficulty score calibrated against published puzzles, and a
 * generator. Both adapters can coexist — this one registers under a distinct id so
 * nothing that already depends on the solver-kit path changes behaviour.
 *
 * yajilin-kit's own model is deliberately thin (a grid of `{ qdir, qnum }` cells, which is
 * the puzz.link representation), so the conversion is just index arithmetic in each
 * direction.
 */

import {
  band,
  countSolutions,
  createBoard,
  difficulty,
  encodeCode,
  extractSolution,
  generateLoop,
  generatePattern,
  runAll,
  Rng,
  validateSolution,
  type Board as YajilinBoard,
  type Solution as YajilinSolution,
} from 'yajilin-kit';

import type { SolverAdapter, SolveResult } from '../types';
import type { PuzzleState, GridConfig } from '../../types';
import { getCellIndexById } from '../../utils/gridUtils';
import { getDirectionalCluesFromElements } from '../../utils/numberEntries';

/** puzzle-kit and yajilin-kit both number directions 1=up, 2=down, 3=left, 4=right. */
const CLUE_COLOR = '#000000';
const LINE_COLOR = '#22C55E';

/**
 * Builds a yajilin-kit board from puzzle-kit's problem layer.
 *
 * puzzle-kit writes an arrow with no number as -2, which is exactly what the puzz.link
 * format (and therefore yajilin-kit) uses, so that value passes straight through.
 */
export function toYajilinBoard(
  grid: GridConfig,
  problem: PuzzleState['problem']
): YajilinBoard {
  const board = createBoard(grid.cols, grid.rows);
  for (const clue of getDirectionalCluesFromElements(problem)) {
    if (clue.direction === 0) continue;

    let row: number;
    let col: number;
    if (clue.cell !== undefined) {
      row = Math.floor(clue.cell / grid.cols);
      col = clue.cell % grid.cols;
    } else {
      const index = getCellIndexById(clue.cellId, grid);
      if (!index) continue;
      row = index.row;
      col = index.col;
    }
    if (row < 0 || row >= grid.rows || col < 0 || col >= grid.cols) continue;

    const cell = board.cell[row * grid.cols + col];
    if (!cell) continue;
    cell.qdir = clue.direction;
    cell.qnum = clue.value;
  }
  return board;
}

/** Converts a yajilin-kit answer into puzzle-kit's answer layer. */
export function toPuzzleKitAnswer(
  grid: GridConfig,
  solution: YajilinSolution
): PuzzleState['answer'] {
  const answer: PuzzleState['answer'] = {
    surfaces: {},
    lines: {},
    edges: {},
    walls: {},
    numbers: {},
    symbols: {},
    cages: {},
    specials: {},
    boxLines: {},
  };

  let surfaceId = 1;
  solution.blacks.forEach((id) => {
    const x = id & 0xff;
    const y = id >> 16;
    const key = `surface-${surfaceId++}`;
    answer.surfaces[key] = {
      id: key,
      cellId: `cell-${y}-${x}`,
      color: CLUE_COLOR,
      layer: 'answer',
    };
  });

  let lineId = 1;
  const addLine = (fromRow: number, fromCol: number, toRow: number, toCol: number) => {
    const key = `line-${lineId++}`;
    answer.lines[key] = {
      id: key,
      from: `cell-${fromRow}-${fromCol}`,
      to: `cell-${toRow}-${toCol}`,
      color: LINE_COLOR,
      style: 'solid',
      thickness: 'normal',
      layer: 'answer',
    };
  };

  solution.horizontal.forEach((id) => {
    const x = id & 0xff;
    const y = id >> 16;
    if (x + 1 < grid.cols) addLine(y, x, y, x + 1);
  });
  solution.vertical.forEach((id) => {
    const x = id & 0xff;
    const y = id >> 16;
    if (y + 1 < grid.rows) addLine(y, x, y + 1, x);
  });

  return answer;
}

/** Node budget for one search. Large enough for the published sizes, small enough to return. */
const MAX_NODES = 500000;

export const yajilinKitSolverAdapter: SolverAdapter = {
  pid: 'yajilin-kit',

  async solve(grid: GridConfig, problem: PuzzleState['problem']): Promise<SolveResult> {
    const startTime = performance.now();
    try {
      const board = toYajilinBoard(grid, problem);

      // The constraint engine decides; the technique solver only scores. Asking the
      // engine for two solutions distinguishes "unsolvable", "unique" and "ambiguous" in
      // one pass, which the technique solver cannot do on its own.
      const result = countSolutions(board, 2, MAX_NODES);
      const time = () => performance.now() - startTime;

      if (result.aborted) {
        return { success: false, status: 'timeout', error: 'Search budget exhausted', time: time() };
      }
      if (result.solutions.length === 0) {
        return { success: false, status: 'unsolvable', error: 'No solution exists', time: time() };
      }

      const solution = result.solutions[0]!;
      const answer = toPuzzleKitAnswer(grid, solution);
      if (result.solutions.length > 1) {
        return {
          success: false,
          status: 'multiple',
          error: 'Multiple solutions exist',
          partialAnswer: answer,
          time: time(),
          solutionCount: result.solutions.length,
        };
      }
      return { success: true, status: 'solved', answer, time: time(), solutionCount: 1 };
    } catch (error) {
      return {
        success: false,
        status: 'error',
        error: error instanceof Error ? error.message : 'Unknown error',
        time: performance.now() - startTime,
      };
    }
  },

  async checkUniqueness(grid: GridConfig, problem: PuzzleState['problem']): Promise<number> {
    const result = countSolutions(toYajilinBoard(grid, problem), 2, MAX_NODES);
    return result.aborted ? -1 : result.solutions.length;
  },
};

export type YajilinDifficulty = {
  /** Raw score; see yajilin-kit's README for how it is calibrated. */
  score: number;
  band: string;
  /** False when the technique solver could not finish — the puzzle needs more than it models. */
  solvedByTechniques: boolean;
};

/**
 * Scores a puzzle the way a player would experience it, by running the technique solver
 * and weighting the deductions it needed. A puzzle the technique solver cannot finish is
 * still reported, with `solvedByTechniques` false, because the score is then a lower bound.
 */
export function estimateDifficulty(
  grid: GridConfig,
  problem: PuzzleState['problem']
): YajilinDifficulty {
  const outcome = runAll(toYajilinBoard(grid, problem));
  const score = difficulty(outcome);
  return { score, band: band(score), solvedByTechniques: outcome.status === 'completed' };
}

export type GeneratedPuzzle = {
  /** puzz.link code, ready to hand to an importer. */
  code: string;
  answer: PuzzleState['answer'];
  difficulty: YajilinDifficulty;
};

export type GenerateRequest = {
  cols: number;
  rows: number;
  seed: number;
  /** "loop" draws the answer first; "pattern" fixes the clue positions first. */
  mode?: 'loop' | 'pattern';
  clues?: number;
  symmetry?: 'none' | 'rot2' | 'rot4' | 'mirror-h' | 'mirror-v';
  attempts?: number;
  dpMin?: number;
  dpMax?: number;
};

/**
 * Generates a puzzle and returns it in both representations. Runs synchronously and can
 * take seconds, so callers on the UI thread should drive it from a worker — the same
 * pattern `src/npgen/` already uses.
 */
export function generateYajilin(request: GenerateRequest): GeneratedPuzzle | undefined {
  const rng = new Rng(request.seed);
  const options = {
    cols: request.cols,
    rows: request.rows,
    clues: request.clues,
    attempts: request.attempts ?? 20,
    dpMin: request.dpMin,
    dpMax: request.dpMax,
    maxNodes: MAX_NODES,
    symmetry: request.symmetry,
  };
  const generated =
    request.mode === 'pattern' ? generatePattern(rng, options) : generateLoop(rng, options);
  if (!generated) return undefined;

  // Belt and braces: the generator already checks this, but a puzzle leaving the library
  // is worth re-validating against the rules before it reaches a user.
  if (validateSolution(generated.board, generated.solution).length > 0) return undefined;

  const grid = { rows: request.rows, cols: request.cols } as GridConfig;
  const score = difficulty(generated.outcome);
  return {
    code: encodeCode(generated.board),
    answer: toPuzzleKitAnswer(grid, generated.solution),
    difficulty: {
      score,
      band: band(score),
      solvedByTechniques: generated.outcome.status === 'completed',
    },
  };
}

/** Re-exported so a caller can check an answer it did not get from this adapter. */
export function validateYajilinAnswer(
  grid: GridConfig,
  problem: PuzzleState['problem'],
  solution: YajilinSolution
): string[] {
  return validateSolution(toYajilinBoard(grid, problem), solution).map((error) => error.kind);
}

export { extractSolution };
