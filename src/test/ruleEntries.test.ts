import { expect, it } from 'vitest';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { lattice } from '../constraints/helpers/lattice';
import { runDataDrivenValidation } from '../constraints/validators';
import { numberEntries } from '../constraints/schemas/numberEntries';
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
const board = (pid: string) => {
  const session = open(pid);
  const { store, schema } = session;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  store.setState({ currentSchemaId: schema.pid, puzzle: { problem: createEmptyElements(), answer: createEmptyElements() } });
  const s = store.getState();
  s.setActiveLayer('problem');
  s.historyManager.clear();
  const check = (puzzle = store.getState().puzzle) => runDataDrivenValidation(puzzle, s.grid, schema, {}, s.topology, 'topology');
  return { s, store, check, session };
};
const base = { layer: 'problem' as const, color: '#000000', size: 'large' as const };
const number = (cellId: string, value: string, layer: 'answer' | 'problem' = 'answer') =>
  ({ ...base, position: 'center' as const, cellId, layer, value });
const symbol = (cellId: string, symbolType: string, pointType: 'edge' | 'cell' = 'cell') =>
  ({ ...base, cellId, pointType, symbolType, rotation: 0 });
const blank = (cellId: string) => ({ cellId, layer: 'answer' as const, color: '#000000', displayMode: 'dot' as const });

it.each(numberEntries)('keeps $pid example references and validation across save and load', ({ pid }) => {
  const session = open(pid, true);
  const original = url(session);
  const { session: next } = readPresetFile(JSON.parse(writePresetFile(session, 'play')));
  expect(next.store.getState().activeLayer).toBe('answer');
  expect(next.store.getState().puzzle).toEqual(session.store.getState().puzzle);
  expect(next.store.getState().canUndo()).toBe(false);
  expect(url(next)).toBe(original);
  const s = next.store.getState();
  const b = lattice({ ...s, referenceMode: 'topology' })!;
  expect(b.cells.size).toBe(s.grid.rows * s.grid.cols);
  expect(s.addNumber(number('cell-98-99', '1'))).toBe('');
  expect(s.addNumber(number(b.cell(0, 0)!.id, '0'))).toBe('');
});

it('uses the four live internal edges, replaces a dot in place and rejects stale and wrong-kind targets', () => {
  const { s, store, check, session } = board('kropki');
  expect(s.addSymbol(symbol('a|b', 'circle', 'edge'))).toBe(''); // boundary and namesake cell
  expect(s.addSymbol(symbol('border / 1', 'circle'))).toBe('');
  expect(s.addNumber(number('a|b', '1', 'problem'))).toBe('');
  const dot = (edge: string, black = false) => s.addSymbol(symbol(edge, black ? 'circle-filled' : 'circle', 'edge'));
  const first = dot('border / 1');
  expect(first).toBeTruthy();
  expect(url(session)).toMatch(/kropki\/2\/2\/90$/);
  expect(dot('border / 1', true)).toBe(first);
  expect(url(session)).toMatch(/kropki\/2\/2\/i0$/);
  s.undo();
  expect(url(session)).toMatch(/90$/);
  s.redo();
  expect(store.getState().puzzle.problem.symbols[first].symbolType).toBe('circle-filled');
  for (const edge of ['border / 2', 'border / 6', 'border / 7']) expect(dot(edge)).toBeTruthy();
  expect(url(session)).toMatch(/m9$/);
  for (const [id, n] of [['a|b', '1'], ['cell-0-0', '2'], ['A', '2'], ['a', '1']])
    expect(s.addNumber(number(id, n))).toBeTruthy();
  expect(check().complete).toBe(true);
  for (const cellId of ['edge-h-0-1', 'cell-0-0', 'a|b', 'border / 2']) {
    const puzzle = structuredClone(store.getState().puzzle);
    puzzle.problem.symbols[first].cellId = cellId;
    expect(check(puzzle).errors[0]?.failcode).toBe('unavailable');
  }
  s.removeSymbol(first);
  expect(check().errors[0]).toMatchObject({ failcode: 'valueDots', elements: ['a|b', 'cell-0-0'] });
});

it('distinguishes confirmed blanks and digits, keeping a required digit when a question is added', () => {
  const { s, store, check, session } = board('sukoro');
  const a = s.addSurface(blank('a|b'));
  expect(a).toBeTruthy();
  const n = s.addNumber(number('a|b', '1'));
  expect(n).toBeTruthy();
  expect(store.getState().puzzle.answer.surfaces).toEqual({});
  s.undo();
  expect(store.getState().puzzle.answer.surfaces[a].cellId).toBe('a|b');
  s.redo();
  const question = s.addSymbol(symbol('a|b', 'text-clue:?'));
  expect(question).toBeTruthy();
  expect(url(session)).toMatch(/sukoro\/2\/2\/\.c$/);
  expect(store.getState().puzzle.answer.numbers[n].value).toBe('1');
  expect(s.addSurface(blank('a|b'))).toBe('');
  expect(s.addNumber(number('a|b', '5'))).toBe('');
  const fixed = s.addNumber(number('a|b', '2', 'problem'));
  expect(store.getState().puzzle.problem.symbols[question]).toBeUndefined();
  expect(store.getState().puzzle.answer.numbers[n]).toBeUndefined();
  expect(s.addNumber(number('a|b', '2'))).toBe('');
  s.undo();
  expect(store.getState().puzzle.problem.numbers[fixed]).toBeUndefined();
  expect(store.getState().puzzle.problem.symbols[question]).toBeDefined();
  expect(store.getState().puzzle.answer.numbers[n].value).toBe('1');
  s.setActiveLayer('answer');
  s.removeNumber(n);
  expect(check().errors[0]).toMatchObject({ failcode: 'valueRequired', elements: ['a|b'] });
});

it('removes an answer together with a circle and restores the same annotations on undo', () => {
  const { s, store } = board('bosanowa');
  expect(s.addNumber(number('A', '18'))).toBe('');
  const circle = s.addSymbol(symbol('A', 'circle'));
  const digit = s.addNumber(number('A', '18'));
  expect(digit).toBeTruthy();
  expect(s.addNumber(number('A', '1000'))).toBe('');
  expect(s.addSurface(blank('A'))).toBe('');
  s.removeSymbol(circle);
  expect(store.getState().puzzle.answer.numbers).toEqual({});
  s.undo();
  expect(store.getState().puzzle.answer.numbers[digit].value).toBe('18');
  expect(store.getState().puzzle.problem.symbols[circle].cellId).toBe('A');
  s.redo();
  expect(s.addNumber(number('A', '2'))).toBe('');
});
