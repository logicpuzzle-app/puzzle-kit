import { lattice } from '../constraints/helpers/lattice';
import { expect, it } from 'vitest';
import { listRulePresets } from '../rule-kit/bindings';
import { puzzleKitHost } from '../rule-kit/host';
import { createRuleSession } from '../rule-kit/session';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { solverBoard } from '../rule-kit/solverBoard';
import { solverKitUrl } from '../solver/sdkInput';

const presets = listRulePresets(puzzleKitHost).map(p => [p.binding.schema.pid, p.binding.schema] as const);

it.each(presets)('round trips %s with its original identifiers and solver inputs', (pid, schema) => {
  const session = createRuleSession(schema, true);
  const before = session.store.getState();
  const first = solverBoard(before);
  const data = JSON.parse(writePresetFile(session, 'play'));
  const copy = readPresetFile(data);
  expect(copy.mode).toBe('play');
  expect(copy.session.schema.pid).toBe(pid);
  expect(copy.session.store).not.toBe(session.store);
  const after = copy.session.store.getState();
  expect(after.canUndo()).toBe(false);
  expect(after.useTopology).toBe(before.useTopology);
  expect(JSON.parse(after.exportPuzzle()).state).toEqual(data.board.state);
  const next = solverBoard(after);
  expect(solverKitUrl(pid, next.grid, next.problem)).toBe(solverKitUrl(pid, first.grid, first.problem));
});

it('keeps progress across reopening and rejects swapped definitions and stale references', () => {
  const schema = puzzleKitHost.catalog.getSchema('creek')!;
  const session = createRuleSession(schema, true);
  const state = session.store.getState();
  state.setActiveLayer('answer');
  const first = lattice({ ...state, referenceMode: 'topology' })!.cell(0, 0)!;
  const id = state.addSurface({ cellId: first.id, layer: 'answer', color: '#000000' });
  expect(id).toBeTruthy();
  const settings = session.store.getState().savedInputModes;
  expect(settings.edit).not.toBe(settings.play);
  const contents = writePresetFile(session, 'play');
  const data = JSON.parse(contents);
  const copy = readPresetFile(data);
  expect(copy.session.store.getState().savedInputModes).toEqual(settings);
  expect(copy.session.store.getState().puzzle.answer.surfaces[id].cellId).toBe(first.id);
  for (const fields of [
    { format: 'puzzle-kit/rule-board' }, { version: 0 }, { mode: 'draw' },
    { extra: 'other' }, { set: { ...data.set, constraints: data.set.constraints.slice(1) } },
    { board: { ...data.board, grid: { ...data.board.grid, cols: Number.MAX_SAFE_INTEGER } } },
    { board: { ...data.board, constraintSettings: { ...data.board.constraintSettings, currentSchemaId: 'context' } } },
  ]) expect(() => readPresetFile({ ...data, ...fields })).toThrow();
  data.board.state.answer.surfaces[id].cellId = 'cell-99-99';
  expect(() => readPresetFile(data)).toThrow();
  const bad = JSON.parse(contents);
  const clue = Object.keys(bad.board.state.problem.symbols)[0];
  bad.board.state.problem.symbols[clue].cellId = 'vertex-99-99';
  expect(() => readPresetFile(bad)).toThrow();
  expect(session.store.getState().puzzle.answer.surfaces[id].cellId).toBe(first.id);
  session.store.getState().undo();
  expect(session.store.getState().puzzle.answer.surfaces[id]).toBeUndefined();
  session.store.getState().redo();
  expect(session.store.getState().puzzle.answer.surfaces[id].cellId).toBe(first.id);
});
