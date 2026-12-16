import type { PuzzleStore } from '../store/slices/types';
import { lattice } from '../constraints/helpers/lattice';
import { solverBoard } from './solverBoard';
import { prepareRuleBoard } from './nativeProgram';
import { readLineAnswer } from './lineAnswer';
import { answerInputs } from './answerPlan';
import { readCellAnswer } from './cellAnswer';
import { onlyMarks } from './boardPlan';
import type { Constraint } from './sets';
import { requestProgram } from './worker';

type Board = Parameters<typeof solverBoard>[0];
export type CheckMode = 'check' | 'judge';

/** Only the worker sees the external row-major numbering. Derive it from
 * the same rectangular board as the clues, including any display margins. */
export function programRequest(constraints: readonly Constraint[], board: Board, op: CheckMode) {
  if (board.currentSchemaId !== null) throw Error('Wrong board');
  const view = solverBoard(board);
  const { plan, request, limits } = prepareRuleBoard(constraints, view.grid, view.problem);
  if (!plan) throw Error('Unsupported answer');
  const context = { ...board, referenceMode: board.useTopology ? 'topology' as const : 'grid' as const };
  const b = lattice(context);
  if (!b || b.h !== request.puzzle.h || b.w !== request.puzzle.w ||
      b.rows.some(row => row.length !== b.w) || b.cells.size !== b.h * b.w) throw Error('Incomplete board');
  const { cells, path } = answerInputs(plan);
  const answer = board.puzzle.answer;
  const allowed: (keyof typeof answer)[] = cells ? [cells] : [];
  if (path) allowed.push('lines');
  onlyMarks(answer, allowed);

  // Partial checks leave missing marks open. Only submission fills them in.
  const blank = op === 'check' ? null : 0;
  const lines = path ? readLineAnswer(path, context, b, blank) : {};
  if (!cells) return { ...request, op, state: lines };
  const values = readCellAnswer(cells, answer, b, request.puzzle.cells, limits, blank);
  return { ...request, op, state: { ...lines, ...values } };
}

export async function checkProgram(constraints: readonly Constraint[], state: PuzzleStore,
  op: CheckMode, signal: AbortSignal): Promise<boolean> {
  const data = await requestProgram(programRequest(constraints, state, op), signal);
  if (!data || typeof data !== 'object' || 'error' in data) throw Error('Cannot check this puzzle');
  const key = op === 'check' ? 'ok' : 'solved';
  const result = (data as Record<string, unknown>)[key];
  if (typeof result !== 'boolean') throw Error('Invalid check response');
  return result;
}
