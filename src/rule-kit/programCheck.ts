import type { PuzzleStore } from '../store/slices/types';
import { isBlackSurface, lattice } from '../constraints/helpers/lattice';
import { solverBoard } from './solverBoard';
import { prepareRuleBoard } from './nativeProgram';
import { fixedShade, onlyMarks, shadingPlan } from './shadingPlan';
import type { Constraint } from './sets';
import { requestProgram } from './worker';

type Board = Parameters<typeof solverBoard>[0];
export type CheckMode = 'check' | 'judge';

/** Only the worker sees the external row-major numbering. Derive it from
 * the same rectangular board as the clues, including any display margins. */
export function shadingRequest(constraints: readonly Constraint[], board: Board, op: CheckMode) {
  const plan = shadingPlan(constraints);
  if (!plan || board.currentSchemaId !== null) throw Error('Wrong board');
  const view = solverBoard(board);
  const { request } = prepareRuleBoard(constraints, view.grid, view.problem);
  const b = lattice({ ...board, referenceMode: board.useTopology ? 'topology' : 'grid' });
  if (!b || b.h !== request.puzzle.h || b.w !== request.puzzle.w ||
      b.rows.some(row => row.length !== b.w) || b.cells.size !== b.h * b.w) throw Error('Incomplete board');
  const answer = board.puzzle.answer;
  onlyMarks(answer, plan.answer === 'star' ? ['symbols'] : ['surfaces']);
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
  return { ...request, op, state: { shade } };
}

export async function checkProgram(constraints: readonly Constraint[], state: PuzzleStore,
  op: CheckMode, signal: AbortSignal): Promise<boolean> {
  const data = await requestProgram(shadingRequest(constraints, state, op), signal);
  if (!data || typeof data !== 'object' || 'error' in data) throw Error('Cannot check this puzzle');
  const key = op === 'check' ? 'ok' : 'solved';
  const result = (data as Record<string, unknown>)[key];
  if (typeof result !== 'boolean') throw Error('Invalid check response');
  return result;
}
