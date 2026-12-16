import type { PuzzleStore } from '../store/slices/types';
import { isBlackSurface, lattice } from '../constraints/helpers/lattice';
import { solverBoard } from './solverBoard';
import { prepareRuleBoard } from './nativeProgram';
import { readLineAnswer } from './lineAnswer';
import { fixedShade, onlyMarks } from './boardPlan';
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
  const answer = board.puzzle.answer;
  if (plan.answer === 'number') {
    onlyMarks(answer, ['numbers']);
    if (!limits) throw Error('Missing number bounds');
    const filled = new Map<string, number>();
    for (const { cellId, position, value } of Object.values(answer.numbers)) {
      const n = Number(value);
      if (position !== 'center' || !b.cells.has(cellId) || filled.has(cellId) || !Number.isSafeInteger(n) ||
          String(n) !== value || n < 1) throw Error('Invalid answer digit');
      filled.set(cellId, n);
    }
    const value = b.rows.flat().map((id, slot) => {
      const digit = filled.get(id);
      const clue = request.puzzle.cells[slot];
      if (digit !== undefined && (clue !== null || digit > limits[slot])) throw Error('Conflicting digit');
      return typeof clue === 'number' ? clue : digit ?? (op === 'check' ? null : 0);
    });
    return { ...request, op, state: { value } };
  }
  const marks = plan.answer === 'path' ? readLineAnswer(plan.path, context, b, op) : {};
  if (plan.answer === 'path') {
    onlyMarks(answer, plan.shade ? ['lines', 'surfaces'] : ['lines']);
    if (!plan.shade) return { ...request, op, state: marks };
  } else {
    onlyMarks(answer, plan.answer === 'star' ? ['symbols'] : ['surfaces']);
  }
  const values = new Map<string, number>();
  for (const symbol of Object.values(answer.symbols)) {
    const { cellId, symbolType, pointType } = symbol;
    if (pointType !== 'cell' || !b.cells.has(cellId) || values.has(cellId)) throw Error('Invalid answer symbol');
    if (symbolType === 'star-filled') values.set(cellId, 1);
    else if (symbolType === 'cross') values.set(cellId, 0);
    else throw Error('Unexpected star mark');
  }
  for (const surface of Object.values(answer.surfaces)) {
    const { cellId, color, displayMode } = surface;
    if (!b.cells.has(cellId) || values.has(cellId)) throw Error('Invalid answer cell');
    if (displayMode === 'dot' || color.toLowerCase() === '#cfcfcf') values.set(cellId, 0);
    else if (isBlackSurface(surface)) values.set(cellId, 1);
    else throw Error('Unknown shading');
  }
  // A partial check leaves unmarked cells open. Submit interprets them as white.
  const shade = b.rows.flat().map((id, slot) =>
    values.get(id) ?? fixedShade(request.puzzle.cells[slot]) ?? (op === 'check' ? null : 0));
  return { ...request, op, state: { ...marks, shade } };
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
