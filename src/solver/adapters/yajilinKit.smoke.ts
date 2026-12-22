/**
 * End-to-end smoke test for the yajilin-kit adapter.
 *
 * Compiling proves the types line up; this proves a real puzzle survives the round trip
 * through puzzle-kit's model — clues in, answer out, and back again.
 *
 * Run with: npx tsx src/solver/adapters/yajilinKit.smoke.ts
 */

import { decodeUrl } from 'yajilin-kit';

import type { GridConfig, PuzzleState } from '../../types';
import {
  estimateDifficulty,
  generateYajilin,
  toPuzzleKitAnswer,
  toYajilinBoard,
  yajilinKitSolverAdapter,
} from './yajilinKit';

const PUBLISHED = 'yajilin/10/10/r31d32k22b31d23b31k33r12c40c13n';

/** Turns a puzz.link code into the puzzle-kit problem layer the adapter expects. */
function problemFromCode(code: string): { grid: GridConfig; problem: PuzzleState['problem'] } {
  const board = decodeUrl(code);
  const grid = { rows: board.rows, cols: board.cols } as GridConfig;
  const numbers: PuzzleState['problem']['numbers'] = {};
  board.cell.forEach((cell, index) => {
    if (cell.qnum === -1) return;
    const row = Math.floor(index / board.cols);
    const col = index % board.cols;
    const id = `number-${index}`;
    numbers[id] = {
      id,
      cellId: `cell-${row}-${col}`,
      value: cell.qnum === -2 ? '?' : String(cell.qnum),
      direction: cell.qdir,
      layer: 'problem',
    } as PuzzleState['problem']['numbers'][string];
  });
  const problem = {
    surfaces: {},
    lines: {},
    edges: {},
    walls: {},
    numbers,
    symbols: {},
    cages: {},
    specials: {},
    boxLines: {},
  } as PuzzleState['problem'];
  return { grid, problem };
}

async function main(): Promise<void> {
  const { grid, problem } = problemFromCode(PUBLISHED);

  // The clues must survive the conversion into yajilin-kit's board.
  const board = toYajilinBoard(grid, problem);
  const clues = board.cell.filter((cell) => cell.qnum !== -1).length;
  console.log(`clues carried across: ${clues}`);

  const result = await yajilinKitSolverAdapter.solve(grid, problem);
  console.log(
    `solve: success=${result.success} status=${result.status} ` +
      `solutions=${result.solutionCount} time=${Math.round(result.time ?? 0)}ms`
  );
  console.log(
    `answer: ${Object.keys(result.answer?.surfaces ?? {}).length} black cells, ` +
      `${Object.keys(result.answer?.lines ?? {}).length} line segments`
  );

  const count = await yajilinKitSolverAdapter.checkUniqueness!(grid, problem);
  console.log(`uniqueness: ${count} solution(s)`);

  const estimate = estimateDifficulty(grid, problem);
  console.log(
    `difficulty: ${estimate.score} (${estimate.band}), ` +
      `technique solver finished: ${estimate.solvedByTechniques}`
  );

  const generated = generateYajilin({ cols: 10, rows: 10, seed: 1, attempts: 10 });
  if (!generated) {
    console.log('generate: failed');
  } else {
    console.log(
      `generate: ${generated.code} dp=${generated.difficulty.score} (${generated.difficulty.band})`
    );
    // The generated answer must also round-trip back into puzzle-kit's model.
    const regenerated = toPuzzleKitAnswer(grid, decodeAnswer(generated));
    console.log(
      `generated answer: ${Object.keys(regenerated.surfaces).length} black cells, ` +
        `${Object.keys(regenerated.lines).length} line segments`
    );
  }
}

/** The generator hands back a puzzle-kit answer; this recovers the raw solution for reuse. */
function decodeAnswer(generated: NonNullable<ReturnType<typeof generateYajilin>>) {
  const blacks = new Set<number>();
  const horizontal = new Set<number>();
  const vertical = new Set<number>();
  const cellId = (id: string) => {
    const parts = id.split('-');
    return { row: Number(parts[1] ?? 0), col: Number(parts[2] ?? 0) };
  };
  for (const surface of Object.values(generated.answer.surfaces)) {
    const { row, col } = cellId(surface.cellId);
    blacks.add((row << 16) | col);
  }
  for (const line of Object.values(generated.answer.lines)) {
    if (!line.from || !line.to) continue;
    const from = cellId(line.from);
    const to = cellId(line.to);
    if (from.row === to.row) horizontal.add((from.row << 16) | Math.min(from.col, to.col));
    else vertical.add((Math.min(from.row, to.row) << 16) | from.col);
  }
  return { blacks, horizontal, vertical };
}

main().catch((error) => {
  console.error(error);
});
