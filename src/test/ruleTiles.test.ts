import { expect, it } from 'vitest';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { lattice } from '../constraints/helpers/lattice';
import { runDataDrivenValidation } from '../constraints/validators';
import { tilePuzzles } from '../constraints/schemas/tilePuzzles';
import { vertexRows } from '../constraints/helpers/vertexRows';
import { vertexSymbol } from '../utils/vertexClueSymbols';
import { createRuleSession } from '../rule-kit/session';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { solverBoard } from '../rule-kit/solverBoard';
import { solverKitUrl } from '../solver/sdkInput';
import { createEmptyElements } from '../store/slices/elements/state';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';

const open = (pid: string, example = false) => createRuleSession(constraintCatalog.getSchema(pid)!, example);
const url = (session: ReturnType<typeof open>) => {
  const input = solverBoard(session.store.getState());
  return solverKitUrl(session.schema.pid, input.grid, input.problem);
};
const board = (pid: string, data: unknown = fixture) => {
  const session = open(pid);
  const { store, schema } = session;
  expect(store.getState().importPuzzle(JSON.stringify(data))).toBe(true);
  store.setState({ currentSchemaId: schema.pid, puzzle: { problem: createEmptyElements(), answer: createEmptyElements() } });
  const s = store.getState();
  s.setActiveLayer('problem');
  s.historyManager.clear();
  const check = (puzzle = store.getState().puzzle) => runDataDrivenValidation(puzzle, s.grid, schema, {}, s.topology, 'topology');
  return { s, store, check, session };
};
const base = { layer: 'problem' as const, color: '#000000', size: 'large' as const };
const clue = (cellId: string, value: string) =>
  ({ ...base, position: 'center' as const, cellId, value });
const symbol = (cellId: string, symbolType: string) =>
  ({ ...base, cellId, symbolType, pointType: 'cell' as const, layer: 'answer' as const, rotation: 0 });
const vertex = (cellId: string, n: 0 | 1 | 2 | 3 | 4) =>
  ({ ...base, cellId, symbolType: vertexSymbol(n), pointType: 'vertex' as const, rotation: 0 });

it.each(tilePuzzles)('preserves $name example clues, tool choices and SDK slots after reopening', ({ pid }) => {
  const session = open(pid, true);
  const original = url(session);
  const { session: loaded } = readPresetFile(JSON.parse(writePresetFile(session, 'play')));
  const state = loaded.store.getState();
  expect(state.puzzle).toEqual(session.store.getState().puzzle);
  expect(state.activeLayer).toBe('answer');
  expect(state.canUndo()).toBe(false);
  expect(url(loaded)).toBe(original);
  expect(state.addSymbol(symbol('cell-98-99', 'diagonal-slash'))).toBe('');
  expect(state.addSymbol(vertex('vertex-98-99', 3))).toBe('');
});

it('keeps vertex clues separate from a diagonal at a cell with the same ID', () => {
  const { s, store, check, session } = board('gokigen');
  const first = vertexRows(s.grid, s)[0][0];
  const b = lattice({ ...s, referenceMode: 'topology' })!;
  expect(first).toBe('a|b');
  expect(b.cell(0, 0)?.id).toBe(first);
  expect(s.addNumber(clue(first,'2'))).toBe('');
  expect(s.addSymbol(symbol(first,'triangle-white'))).toBe('');
  expect(s.addSymbol(vertex('cell-0-0', 2))).toBe('');
  expect(s.addSymbol(vertex(first, 0))).toBeTruthy();
  expect(url(session)).toMatch(/gokigen\/2\/2\/0n$/);
  expect(check().errors[0].failcode).toBe('slantComplete');
  for (const id of b.rows.flat()) expect(s.addSymbol(symbol(id, 'diagonal-slash'))).toBeTruthy();
  expect(check().complete).toBe(true);
  const valid = store.getState().puzzle;
  expect(s.addSymbol(vertex(first, 1))).toBeTruthy();
  expect(check().errors[0].failcode).toBe('slantDegree');
  expect(store.getState().puzzle.answer).toEqual(valid.answer);
  s.undo();
  expect(store.getState().puzzle).toEqual(valid);
  expect(check().complete).toBe(true);
  const stale = JSON.parse(writePresetFile(session, 'play'));
  const [id] = Object.keys(valid.problem.symbols);
  stale.board.state.problem.symbols[id].cellId = 'vertex-0-0';
  expect(() => readPresetFile(stale)).toThrow();
});

it('protects numbered and unnumbered black cells and restores their previous marks atomically', () => {
  const { s, store, check } = board('shakashaka');
  const ids = lattice({ ...s, referenceMode: 'topology' })!.rows.flat();
  const keys = ['triangle-nw', 'triangle-ne', 'triangle-sw', 'triangle-se'];
  expect(s.addNumber(clue(ids[0], '5'))).toBe('');
  expect(s.addSymbol(symbol(ids[0], 'diagonal-slash'))).toBe('');
  expect(s.addSymbol({ ...symbol(ids[0], keys[0]), rotation: 90 })).toBe('');
  for (const [i, key] of keys.entries()) expect(s.addSymbol(symbol(ids[i], key))).toBeTruthy();
  expect(check().complete).toBe(true);
  const valid = store.getState().puzzle;
  for (const text of ['?', '0']) {
    expect(s.addNumber(clue(ids[0], text))).toBeTruthy();
    expect(Object.values(store.getState().puzzle.answer.symbols)).toHaveLength(3);
    expect(s.addSymbol(symbol(ids[0], keys[0]))).toBe('');
    s.undo();
    expect(store.getState().puzzle).toEqual(valid);
    s.redo();
    expect(Object.values(store.getState().puzzle.answer.symbols)).toHaveLength(3);
    s.undo();
  }
});

it('keeps a dot distinct from an undecided Slash Pack cell and rejects duplicate or stale answer targets', () => {
  const { s, store, check, session } = board('slashpack');
  const [a, b, c, d] = lattice({ ...s, referenceMode: 'topology' })!.rows.flat();
  expect(s.addNumber(clue(a, '0'))).toBe('');
  expect(s.addNumber(clue(a, '1'))).toBeTruthy();
  expect(s.addNumber(clue(d, '1'))).toBeTruthy();
  expect(s.addSymbol(symbol(a,'diagonal-slash'))).toBe('');
  const slot = s.addSymbol(symbol(b, 'triangle-white'));
  expect(slot).toBeTruthy();
  expect(s.addSymbol(symbol(b, 'diagonal-slash'))).toBe(slot);
  expect(check().errors[0].failcode).toBe('slashEndpoint');
  s.undo();
  expect(store.getState().puzzle.answer.symbols[slot].symbolType).toBe('triangle-white');
  s.redo();
  expect(s.addSymbol(symbol(c,'diagonal-slash'))).toBeTruthy();
  expect(check().complete).toBe(true);
  const saved = JSON.parse(writePresetFile(session,'play'));
  const marks = saved.board.state.answer.symbols;
  marks.extra = { ...marks[slot], id: 'extra' };
  expect(() => readPresetFile(saved)).toThrow();
  delete marks.extra;
  marks[slot].cellId = 'cell-1-1';
  expect(() => readPresetFile(saved)).toThrow();
});
