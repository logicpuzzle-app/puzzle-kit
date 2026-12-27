import { inputContext, inputProjection } from './shared/board';
import { structuralKey } from './sets';
import { readAnswer } from './shared/answer';
import { isFaceFormat } from '../constraints/helpers/faceMesh.js';
import { cellAlphabet } from './valueReadings.js';
import { lineMarker, wallDigitMax } from '../constraints/helpers/wallColors';
import { withTargets } from '../constraints/helpers/gridTransfer.js';
import { lockedByBackground } from '../constraints/helpers/cellBackground.js';
import type { PuzzleStore } from '../store/slices/types';
import { lattice } from '../constraints/helpers/lattice';
import { solverBoard } from './solverBoard';
import { prepareRuleBoard } from './nativeProgram';
import { readLineAnswer } from './lineAnswer';
import { readMarkedAnswer } from './markedPairs';
import { answerInputs } from './answerPlan';
import { readCellAnswer } from './cellAnswer';
import { onlyMarks } from './boardInput';
import type { ProgramSource } from './branchExamples';
import { requestProgram } from './worker';

type Board = Parameters<typeof solverBoard>[0];
export type CheckMode = 'check' | 'judge';

/** Only the worker sees the external row-major numbering. Derive it from
 * the same rectangular board as the clues, including any display margins. */
export function programRequest(source: ProgramSource, board: Board, op: CheckMode) {
  return checkProjection(source, board, op).request;
}

/** The slot table is local to this request. Only the request crosses the worker boundary. */
export function checkProjection(source: ProgramSource, board: Board, op: CheckMode) {
  if (board.currentSchemaId !== null) throw Error('Wrong board');
  const view = solverBoard(board, source);
  const { plan, request, limits, answerCells } = prepareRuleBoard(source, view.grid, view.problem);
  if (!plan) throw Error('Unsupported answer');
  const context = { ...board, referenceMode: board.useTopology ? 'topology' as const : 'grid' as const };
  const b = lattice(context);
  if (!b || b.h !== request.puzzle.h || b.w !== request.puzzle.w ||
      b.rows.some(row => row.length !== b.w) || b.cells.size !== b.h * b.w) throw Error('Incomplete board');
  if (plan.shared) {
    const live = inputProjection(inputContext(board), plan.shared, 'constraints' in source ? source.inputs : undefined);
    // The worker uses grid IDs. Answers still use the current board's
    // own IDs. Both projections must describe exactly the same problem.
    if (structuralKey(live.data) !== structuralKey(request.puzzle)) throw Error('Mismatched rule board');
    const { state } = readAnswer(live.layout, board.puzzle.answer, op);
    return { rows: b.rows, request: { ...request, op, state } };
  }
  const { cells, path } = answerInputs(plan);
  const answer = board.puzzle.answer;
  const allowed: (keyof typeof answer)[] = cells ? [cells] : [];
  if (path) allowed.push('lines');
  if (path && plan.edgeCrosses) allowed.push('symbols');
  onlyMarks(answer, allowed);

  // Partial checks leave missing marks open. Only submission fills them in.
  const blank = op === 'check' ? null : 0;
  const lines: ReturnType<typeof readLineAnswer> = plan.joinMarks
    ? readMarkedAnswer(board.grid, request.puzzle.vertexClues, board, answer, blank)
    : path ? readLineAnswer(path, context, b, blank, plan.cellOrder, plan.edgeCrosses) : {};
  if (!cells) return { rows: b.rows, request: { ...request, op, state: lines } };
  const markedSites = withTargets(plan.background, b.h, b.w, request.puzzle.background);
  const whiteSites = markedSites?.map(marked => lockedByBackground(plan.background, marked));
  const values = readCellAnswer(cells, answer, b, answerCells, limits, blank, {
    excludeUnused: plan.hexRooms || isFaceFormat(plan.ring) || plan.ring === 'one-more-hint' || plan.ring === 'inner-board-runs',
    whiteSites, relationPlan: plan.relation ? plan : undefined,
    alphabet: cellAlphabet(plan.valueReading, request.puzzle), symbolReading: plan.symbolReading,
    walls: !!plan.valueReading, markers: lineMarker(plan.count)?.symbols,
    maxDigit: wallDigitMax(plan.ring, request.puzzle.lineDigits),
  });
  return { rows: b.rows, request: { ...request, op, state: { ...lines, ...values } } };
}

export async function checkProgram(source: ProgramSource, state: PuzzleStore,
  op: CheckMode, signal: AbortSignal): Promise<boolean> {
  return checkRequest(programRequest(source, state, op), signal);
}

/** Send the exact projection retained by this check. The board must not
 * be re-read to locate a failure after an asynchronous worker reply. */
export async function checkRequest(request: ReturnType<typeof programRequest>, signal: AbortSignal) {
  const { op } = request;
  const data = await requestProgram(request, signal);
  if (!data || typeof data !== 'object' || Array.isArray(data) || 'error' in data) throw Error('Cannot check this puzzle');
  const key = op === 'check' ? 'ok' : 'solved';
  const result = (data as Record<string, unknown>)[key];
  if (typeof result !== 'boolean' || !Object.hasOwn(data, key) || Object.keys(data).length !== 1)
    throw Error('Invalid check response');
  return result;
}
