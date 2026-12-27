import { PUZZLE_EXPORT_VERSION } from '../constants/version';
import { schemaSet } from '../constraints/ConstraintLibrary';
import { rectangularBounds, sizeIssue } from '../constraints/helpers/boardBounds';
import { runDataDrivenValidation } from '../constraints/validators';
import { projectBoardReferences } from '../utils/referenceModeMigration';
import { listRulePresets, resolveRule } from './bindings';
import { puzzleKitHost } from './host';
import { nativeShape } from './nativeProgram';
import type { RuleRuntime } from './runtime';
import { createRuleSession, type RuleSession } from './session';
import { structuralKey } from './sets';

const format = 'puzzle-kit/preset-board';

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

export function isPresetFile(value: unknown) {
  return object(value) && value.format === format;
}

function check(ok: unknown): asserts ok {
  if (!ok) throw Error('Invalid preset board');
}

/** A file can select an exact local preset, never declare a schema or an
 * executable program. Resolve optional providers from the current runtime. */
export function readPresetFile(data: unknown, runtime?: RuleRuntime) {
  check(object(data) && data.format === format && data.version === 1 && Object.keys(data).length === 5);
  const { mode, board, set } = data;
  check(mode === 'edit' || mode === 'play');
  check(object(board) && board.version === PUZZLE_EXPORT_VERSION && object(board.grid) &&
    object(board.constraintSettings) && object(board.topologySettings) && object(board.state));
  const { grid, topologySettings, constraintSettings } = board;
  check(typeof grid.rows === 'number' && typeof grid.cols === 'number' && grid.gridType === 'square' &&
    !sizeIssue(rectangularBounds, grid.rows, grid.cols));
  for (const key of ['marginTop', 'marginRight', 'marginBottom', 'marginLeft']) {
    const n = grid[key];
    check(n === undefined || typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= rectangularBounds.maxSide);
  }
  check(typeof topologySettings.useTopology === 'boolean' && (!topologySettings.useTopology || object(topologySettings.topology)));
  const pid = constraintSettings.currentSchemaId;
  const preset = listRulePresets(puzzleKitHost).find(p => p.binding.schema.pid === pid);
  check(preset && object(set) && structuralKey(schemaSet(preset.binding.schema)) === structuralKey(set));
  const program = runtime?.programs.find(p => p.doc.key === preset.recordId && nativeShape(p.constraints) &&
    resolveRule(p.doc, puzzleKitHost, runtime.adapters)?.schema.pid === pid);
  const schema = preset.binding.schema;
  const session = createRuleSession(schema, false, program);
  // The editor and player remember separate tools. Import from a neutral
  // layer so applying the current tool cannot overwrite the other one.
  session.store.getState().setActiveLayer('grid');
  check(session.store.getState().importPuzzle(JSON.stringify(board)));
  const state = session.store.getState();
  const restored = JSON.parse(state.exportPuzzle());
  for (const field of ['grid', 'topologySettings', 'constraintSettings', 'state']) {
    check(structuralKey(board[field]) === structuralKey(restored[field]));
  }
  // Resolve references in both layers without switching the session's mode.
  // Progress can contain mistakes. Only an unavailable check blocks loading.
  projectBoardReferences(state, !state.useTopology);
  const result = runDataDrivenValidation(state.puzzle, state.grid, schema, {}, state.topology,
    state.useTopology ? 'topology' : 'grid');
  check(!result.errors.some(e => e.failcode === 'unavailable'));
  state.setActiveLayer(mode === 'play' ? 'answer' : 'problem');
  return { session, mode } as const;
}

export function writePresetFile(session: RuleSession, mode: 'edit' | 'play') {
  const state = session.store.getState();
  check(!state.isSolving && !state.isSolverMode && state.currentSchemaId === session.schema.pid);
  const content = JSON.stringify({
    format, version: 1, mode, set: schemaSet(session.schema), board: JSON.parse(state.exportPuzzle()),
  });
  readPresetFile(JSON.parse(content));
  return content;
}
