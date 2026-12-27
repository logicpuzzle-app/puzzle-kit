import { expect, it } from 'vitest';
import { rotateFixture } from './roomFixture';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { lattice } from '../constraints/helpers/lattice';
import { runDataDrivenValidation } from '../constraints/validators';
import { numberEntries } from '../constraints/schemas/numberEntries';
import { createRuleSession } from '../rule-kit/session';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { solverBoard } from '../rule-kit/solverBoard';
import { solverKitUrl } from '../solver/sdkInput';
import { createEmptyElements } from '../store/slices/elements/state';
import three from '../../e2e/fixtures/line-opaque-board.json';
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

it('keeps the Japanese Sums range, directed hints, opaque cells and player blocks independent', () => {
  const { s, store, check, session } = board('japanesesums');
  expect(s.setRuleCount('sumDigits', 2)).toBe(true);
  const shade = (cellId: string) => s.addSurface({ ...blank(cellId), displayMode: 'fill' });
  for (const value of ['0', '-1', '46', '?,?', '1,', '2*']) expect(s.setOutsideClue('row', 0, value)).toBe(false);
  expect(s.setOutsideClue('row', 0, '3', 'right')).toBe(false);
  expect(s.setOutsideClue('col', 0, '?', 'left')).toBe(false);
  expect(s.setOutsideClue('row', 0, '３')).toBe(true);
  expect(s.setOutsideClue('col', 0, '？')).toBe(true);
  const given = s.addNumber(number('a|b', '1', 'problem'));
  expect(given).toBeTruthy();
  for (const cell of ['a|b', 'cell-1-1', 'border / 1']) {
    expect(shade(cell)).toBe('');
    expect(s.addNumber(number(cell, '1'))).toBe('');
  }
  const request = solverBoard(store.getState());
  expect(url(session)).toMatch(/japanesesums\/2\/2\/2\/\.g3g1i$/);
  expect(s.addNumber(number('cell-0-0', '3'))).toBe('');
  expect(s.addNumber(number('cell-0-0', '2'))).toBeTruthy();
  expect(s.setRuleCount('sumDigits', 1)).toBe(false);
  expect(shade('A')).toBeTruthy();
  const block = shade('a');
  expect(block).toBeTruthy();
  expect(check().complete).toBe(true);
  expect(request.matches(store.getState())).toBe(true);
  expect(s.addNumber(number('a', '2'))).toBeTruthy();
  expect(check().errors[0].failcode).toBe('valueLineOnce');
  s.undo();
  expect(store.getState().puzzle.answer.surfaces[block].cellId).toBe('a');
  expect(s.setOutsideClue('row', 1, '?')).toBe(true);
  expect(request.matches(store.getState())).toBe(false);
  expect(check().errors[0].failcode).toBe('valueRunSums');
  expect(s.setOutsideClue('row', 1, '')).toBe(true);
  expect(check().complete).toBe(true);
  const old = solverBoard(store.getState());
  expect(s.setRuleCount('sumDigits', 4)).toBe(true);
  expect(old.matches(store.getState())).toBe(false);
  s.undo();
  const saved = JSON.parse(writePresetFile(session, 'play'));
  const state = readPresetFile(saved).session.store.getState();
  expect(state.puzzle).toEqual(store.getState().puzzle);
  expect(state.puzzle.problem.ruleParameters).toEqual({ sumDigits: 2 });
  for (const params of [{}, { sumDigits: 1 }, { sumDigits: 10 }, { sumDigits: 2, abcSize: 2 }]) {
    saved.board.state.problem.ruleParameters = params;
    expect(() => readPresetFile(saved)).toThrow();
  }
});

it('sends the Japanese Sums example in SDK order and keeps the original printed order', () => {
  const session = open('japanesesums', true);
  expect(url(session)).toMatch(/japanesesums\/5\/5\/3\/3\.g33g33g12g33g6h15g21g6h\.2gk32k1r$/);
  const s = session.store.getState();
  expect(s.setRuleCount('sumDigits', 2)).toBe(false);
  expect(Object.values(s.puzzle.problem.colClues!).find(c => c.col === 0)?.text).toBe('?,3');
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

it('requires the correct alphabet on all sides and preserves progress when narrowing it', () => {
  const { store, s, session, check } = board('easyasabc');
  const top = () => s.setOutsideClue('col', 0, 'A', 'top');
  expect(top()).toBe(true);
  expect(s.setOutsideClue('col', 0, 'B', 'bottom')).toBe(true);
  expect(s.setOutsideClue('row', 1, 'A', 'right')).toBe(true);
  expect(s.setOutsideClue('row', 0, 'A')).toBe(true);
  expect(s.setOutsideClue('row', 0, 'C')).toBe(false);
  expect(s.setOutsideClue('row', 0, 'A', 'top')).toBe(false);
  expect(s.setRuleCount('abcSize', 3)).toBe(false);
  expect(s.setRuleCount('abcSize', 1)).toBe(false);
  expect(s.addNumber(number('cell-1-1', 'A', 'problem'))).toBe('');
  expect(s.addNumber(number('border / 1', 'A', 'problem'))).toBe('');
  const fixed = s.addNumber(number('a|b', 'A', 'problem'));
  expect(fixed).toBeTruthy();
  expect(s.addNumber(number('a|b', 'B'))).toBe('');
  expect(s.addSurface(blank('a|b'))).toBe('');
  expect(s.addNumber(number('cell-0-0', '2'))).toBe('');
  expect(s.addNumber(number('cell-0-0', 'C'))).toBe('');
  const request = solverBoard(store.getState());
  expect(url(session)).toMatch(/easyasabc\/2\/2\/2\/1g2g1h11i$/);
  for (const [id, value] of [['cell-0-0', 'B'], ['A', 'B'], ['a', 'A']]) expect(s.addNumber(number(id, value))).toBeTruthy();
  expect(check().complete).toBe(true);
  expect(request.matches(store.getState())).toBe(true);
  expect(s.setOutsideClue('col', 0, 'A', 'bottom')).toBe(true);
  expect(request.matches(store.getState())).toBe(false);
  expect(check().errors[0].failcode).toBe('valueFirstLetter');
  expect(s.setRuleCount('abcSize', 1)).toBe(false);
  s.undo();
  expect(check().complete).toBe(true);
  const saved = JSON.parse(writePresetFile(session, 'play'));
  expect(readPresetFile(saved).session.store.getState().puzzle.problem.numbers[fixed].cellId).toBe('a|b');
  saved.board.state.problem.ruleParameters = { abcSize: 1 };
  expect(() => readPresetFile(saved)).toThrow();
});

it('distinguishes a deliberate blank, a missing letter and a given across alphabet changes', () => {
  const { store, s, check, session } = board('easyasabc');
  expect(s.setRuleCount('abcSize', 1)).toBe(true);
  const one = url(session);
  const before = solverBoard(store.getState());
  expect(s.setRuleCount('abcSize', 2)).toBe(true);
  expect(url(session)).not.toBe(one);
  expect(before.matches(store.getState())).toBe(false);
  s.undo();
  expect(url(session)).toBe(one);
  expect(s.addSurface(blank('a|b'))).toBeTruthy();
  expect(s.addSurface({ ...blank('a'), displayMode: 'fill' })).toBe('');
  expect(s.addNumber(number('cell-0-0', 'A'))).toBeTruthy();
  expect(check().errors[0].failcode).toBe('valueLetterCount');
  expect(s.addNumber(number('A', 'A'))).toBeTruthy();
  expect(check().complete).toBe(true);
  const saved = JSON.parse(writePresetFile(session, 'play'));
  saved.board.state.problem.ruleParameters = { abcSize: 1, clusterSize: 1 };
  expect(() => readPresetFile(saved)).toThrow();
});

it('checks black blocks separately from undecided cells and keeps their records through history', () => {
  const { store, s, session, check } = board('doppelblock', three);
  expect(s.setOutsideClue('row', 0, '0')).toBe(true);
  expect(s.setOutsideClue('row', 1, '0', 'right')).toBe(false);
  expect(s.setOutsideClue('col', 0, '1', 'bottom')).toBe(false);
  expect(s.setOutsideClue('col', 0, '2')).toBe(false);
  expect(s.setOutsideClue('col', 0, '1')).toBe(true);
  expect(s.addNumber(number('cell-99-99', '2'))).toBe('');
  expect(s.addNumber(number('cell-99-99', '1', 'problem'))).toBeTruthy();
  const block = (cellId: string) => ({ ...blank(cellId), displayMode: 'fill' as const });
  expect(s.addSurface(block('cell-99-99'))).toBe('');
  expect(s.addSurface(block('cell-1-1'))).toBe('');
  expect(s.addSurface(blank('cell-0-0'))).toBe('');
  expect(s.addSurface({ ...block('cell-0-0'), color: '#ff0000' })).toBe('');
  for (const cell of ['cell-0-0','cell-2-2','opaque/β','cell-not-numeric','edge-1-2','room::end'])
    expect(s.addSurface(block(cell))).toBeTruthy();
  expect(check().errors[0].failcode).toBe('valueComplete');
  for (const id of ['corner|south', ' 空白 ']) expect(s.addNumber(number(id, '1'))).toBeTruthy();
  expect(check().complete).toBe(true);
  const valid = store.getState().puzzle;
  for (const displayMode of ['', false, null, 'dot']) {
    const malformed = structuredClone(valid);
    Object.assign(Object.values(malformed.answer.surfaces)[0], { displayMode });
    expect(check(malformed).complete).toBe(false);
  }
  expect(s.addNumber(number('cell-2-2','1'))).toBeTruthy();
  expect(check().errors[0].failcode).toBe('valueTwoBlocks');
  s.undo();
  expect(store.getState().puzzle).toEqual(valid);
  expect(s.setOutsideClue('row', 0, '1')).toBe(true);
  expect(check().errors[0].failcode).toBe('valueBetweenBlocks');
  s.undo();
  expect(readPresetFile(JSON.parse(writePresetFile(session, 'play'))).session.store.getState().puzzle).toEqual(valid);
});

it('keeps Roma goals and fixed arrows, allows answering a question and checks the current paths', () => {
  const { s, store, session, check } = board('roma');
  const goal = s.addNumber(number('a|b', '●', 'problem'));
  const fixed = s.addNumber(number('A', '→', 'problem'));
  expect(goal && fixed).toBeTruthy();
  const original = url(session);
  expect(original).toMatch(/roma\/2\/2\/005a4a$/);
  for (const invalid of ['○', '5', '⬆', '↑ ', 'up', '↑↑']) {
    expect(s.addNumber(number('a', invalid, 'problem'))).toBe('');
  }
  s.setActiveLayer('answer');
  for (const cell of ['a|b', 'A', 'border / 1', 'cell-1-1']) expect(s.addNumber(number(cell, '↑'))).toBe('');
  for (const invalid of ['●', '?', '1', '↗']) expect(s.addNumber(number('a', invalid))).toBe('');
  expect(s.addNumber({ ...number('a', '↑'), angle: 0 })).toBe('');
  const bottom = s.addNumber(number('a', '↑'));
  expect(check().errors.map(e => e.failcode)).toContain('valueComplete');
  const top = s.addNumber(number('cell-0-0', '←'));
  expect(top && bottom).toBeTruthy();
  expect(check().complete).toBe(true);
  s.updateNumber(bottom, '←');
  expect(check().errors.map(e => e.failcode)).toEqual(expect.arrayContaining(['valueRoomDirections', 'valueGoal']));
  s.undo();
  s.updateNumber(top, '↑');
  expect(check().errors.map(e => e.failcode)).toContain('valueGoal');
  s.undo();
  s.setActiveLayer('problem');
  const question = s.addNumber(number('cell-0-0', '?', 'problem'));
  expect(question).toBeTruthy();
  const withQuestion = store.getState().puzzle;
  expect(withQuestion.answer.numbers[top].value).toBe('←');
  expect(url(session)).toBe(original);
  expect(check().complete).toBe(true);
  const { session: loaded } = readPresetFile(JSON.parse(writePresetFile(session, 'play')));
  expect(loaded.store.getState().puzzle).toEqual(withQuestion);
  expect(loaded.store.getState().checkAnswer()?.complete).toBe(true);
  s.updateNumber(question, '●');
  const after = store.getState().puzzle;
  expect(after.answer.numbers[top]).toBeUndefined();
  expect(after.answer.numbers[bottom]).toEqual(withQuestion.answer.numbers[bottom]);
  expect(after.problem.numbers[question].value).toBe('●');
  expect(check().complete).toBe(true);
  s.undo();
  expect(store.getState().puzzle).toEqual(withQuestion);
  s.redo();
  expect(store.getState().puzzle).toEqual(after);
  s.undo();
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/roma\/2\/2\/00a4a5$/);
  const stale = structuredClone(store.getState().topology!);
  stale.cells.delete('A');
  store.setState({ topology: stale });
  expect(() => url(session)).toThrow();
});

it('keeps a printed sign fixed, restores the covered sign and projects the current room borders', () => {
  const { s, store, session, check } = board('tontonbeya');
  const edge = (edgeId: string) => ({ ...base, edgeId, lineTarget: 'wall' as const,
    style: 'solid' as const, thickness: 'thick' as const });
  const first = s.addLine(edge('border / 1'));
  const second = s.addLine(edge('border / 7'));
  const clue = s.addNumber(number('a|b', '○', 'problem'));
  expect([first, second, clue].every(Boolean)).toBe(true);
  expect(url(session)).toMatch(/tontonbeya\/2\/2\/o01c$/);
  for (const value of ['◇', '1', 'circle', '◯', '☐', '△○', '○ ']) {
    expect(s.addNumber(number('a', value, 'problem'))).toBe('');
  }
  const invalid = number('a', '△', 'problem');
  expect(s.addNumber({ ...invalid, angle: 0 })).toBe('');
  expect(s.addNumber({ ...invalid, candidates: [1] })).toBe('');
  s.setActiveLayer('answer');
  expect(s.addNumber(number('a|b', '△'))).toBe('');
  for (const value of ['?', '◇', '3']) expect(s.addNumber(number('A', value))).toBe('');
  expect(s.addNumber(number('cell-1-1', '□'))).toBe('');
  const other = s.addNumber(number('cell-0-0', '○'));
  const replaced = s.addNumber(number('A', '□'));
  const bottom = s.addNumber(number('a', '□'));
  expect([other, replaced, bottom].every(Boolean)).toBe(true);
  expect(check().complete).toBe(true);
  s.updateNumber(bottom, '△');
  expect(check().errors.map(e => e.failcode)).toContain('valueSignPair');
  s.undo();
  const before = store.getState().puzzle;
  s.setActiveLayer('problem');
  const question = s.addNumber(number('A', '?', 'problem'));
  const after = store.getState().puzzle;
  expect(after.answer.numbers[replaced]).toBeUndefined();
  expect(after.answer.numbers[bottom]).toEqual(before.answer.numbers[bottom]);
  expect(() => url(session)).toThrow(/question marks/);
  s.undo();
  expect(store.getState().puzzle).toEqual(before);
  s.redo();
  expect(store.getState().puzzle).toEqual(after);
  expect(store.getState().puzzle.problem.numbers[question].value).toBe('?');
  s.undo();
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/tontonbeya\/2\/2\/o0c1$/);
  const stale = structuredClone(store.getState().topology!);
  stale.edges.delete('border / 1');
  store.setState({ topology: stale });
  expect(() => url(session)).toThrow();
});

it('accepts fixed question marks in a manually completed Tontonbeya board', () => {
  const { s, store, session, check } = board('tontonbeya');
  for (const edgeId of ['border / 1', 'border / 7']) {
    expect(s.addLine({ ...base, edgeId, lineTarget: 'wall', style: 'solid', thickness: 'thick' })).toBeTruthy();
  }
  for (const cell of ['a|b', 'cell-0-0']) expect(s.addNumber(number(cell, '?', 'problem'))).toBeTruthy();
  s.setActiveLayer('answer');
  for (const cell of ['A', 'a']) expect(s.addNumber(number(cell, '△'))).toBeTruthy();
  expect(check().complete).toBe(true);
  const { session: loaded } = readPresetFile(JSON.parse(writePresetFile(session, 'play')));
  expect(loaded.store.getState().puzzle).toEqual(store.getState().puzzle);
  expect(loaded.store.getState().checkAnswer()?.complete).toBe(true);
  expect(() => url(loaded)).toThrow(/question marks/);
});
