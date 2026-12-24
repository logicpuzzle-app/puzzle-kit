import { sizeIssue } from '../constraints/helpers/boardBounds.js';
import { PUZZLE_EXPORT_VERSION } from '../constants/version';
import { branchProgram, branchTitle } from './branchExamples';
import { puzzleKitHost } from './host';
import { nativeShape } from './nativeProgram';
import { programRequest } from './programCheck';
import type { InstalledProgram, RuleRuntime } from './runtime';
import { createProgramSession, type ProgramSession } from './session';
import { constraintSetKey, readConstraints, structuralKey } from './sets';

const format = 'puzzle-kit/rule-board';
const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

export function isBoardFile(data: unknown) {
  return object(data) && data.format === format;
}

function check(ok: unknown): asserts ok {
  if (!ok) throw Error('Invalid rule board');
}

function resolveBranch(program: InstalledProgram, branch: unknown) {
  if (branch === null) return program;
  check(object(branch) && Object.keys(branch).length === 2);
  const entries = program.branchExamples?.filter(e => e.condition === branch.condition && e.number === branch.number);
  check(entries?.length === 1);
  const [entry] = entries;
  const chosen = branchProgram(program, entry.node, entry.number);
  check(chosen);
  return chosen;
}

/** Resolve the installed program before decoding the puzzle. No executable
 * adapter, rule text, sample path or board plan comes from the file. */
export function readBoardFile(data: unknown, runtime: RuleRuntime | undefined, english: boolean) {
  check(object(data) && data.format === format && data.version === 1 && Object.keys(data).length === 6);
  const { mode, board } = data;
  check(mode === 'edit' || mode === 'play');
  const constraints = readConstraints(data.constraints);
  const base = runtime?.index.resolve(constraints);
  check(runtime && base && nativeShape(base.constraints));
  const program = resolveBranch(base, data.branch);
  // An installed branch is a separate program. A missing branch must never
  // turn a file into a preset board or add conditions to a legacy operator.
  if (program.branch) check(constraintSetKey(constraints) === constraintSetKey(base.constraints));
  else check(!runtime.adapters.resolve(base.constraints, puzzleKitHost, base.doc));
  check(object(board) && board.version === PUZZLE_EXPORT_VERSION && object(board.grid));
  const { rows, cols, gridType } = board.grid;
  check(program.board && gridType === program.board.bounds.gridType && typeof rows === 'number' && typeof cols === 'number' &&
    !sizeIssue(program.board.bounds, rows, cols));
  check(object(board.constraintSettings) && board.constraintSettings.currentSchemaId === null &&
    object(board.topologySettings) && typeof board.topologySettings.useTopology === 'boolean' &&
    (!board.topologySettings.useTopology || object(board.topologySettings.topology)));

  // Never replace an open session with a partially restored import. Reuse
  // the Kit decoder and check that neither layer lost marks or references.
  const name = program.branch ? branchTitle(program.branch, english) : (english && program.doc.enName || program.name);
  const session = createProgramSession(program, name);
  check(session.store.getState().importPuzzle(JSON.stringify(board)));
  const state = session.store.getState();
  const restored = JSON.parse(state.exportPuzzle());
  for (const field of ['grid', 'topologySettings', 'constraintSettings', 'state'])
    check(structuralKey(restored[field]) === structuralKey(board[field]));
  programRequest(program, state, 'check');
  return { session, mode } as const;
}

/** The native export carries the actual board, including opaque references.
 * Prove that reopening it gives the same inputs before offering a download. */
export function writeBoardFile(session: ProgramSession, mode: 'edit' | 'play', runtime: RuleRuntime | undefined) {
  const state = session.store.getState();
  check(!state.isSolving && !state.isSolverMode);
  const { program } = session;
  const { constraints, branch } = program;
  const input = programRequest(program, state, 'check');
  const content = JSON.stringify({
    format, version: 1, mode, constraints,
    branch: branch ? { condition: branch.condition, number: branch.number } : null,
    board: JSON.parse(state.exportPuzzle()),
  });
  const { session: copy } = readBoardFile(JSON.parse(content), runtime, false);
  const verified = programRequest(copy.program, copy.store.getState(), 'check');
  check(structuralKey({ puzzle: input.puzzle, state: input.state }) ===
    structuralKey({ puzzle: verified.puzzle, state: verified.state }));
  return content;
}
