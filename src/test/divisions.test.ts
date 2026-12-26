import { expect, it } from 'vitest';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { lattice } from '../constraints/helpers/lattice';
import { runDataDrivenValidation } from '../constraints/validators';
import { divisions } from '../constraints/schemas/divisions';
import { solverKitResult, type KitResult, InvalidSolverOutput } from '../solver/sdkResult';
import { createRuleSession } from '../rule-kit/session';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { solverBoard } from '../rule-kit/solverBoard';
import { solverKitUrl, UnsupportedSolverInput } from '../solver/sdkInput';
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
const number = (cellId: string, value: string, layer: 'answer' | 'problem' = 'problem') =>
  ({ ...base, position: 'center' as const, cellId, layer, value });
const wall = (edgeId: string) => ({
  edgeId, layer: 'answer' as const, lineTarget: 'wall' as const, style: 'solid' as const,
  thickness: 'normal' as const, color: '#000000',
});

it.each(divisions)('opens $pid as a standalone preset, preserving complete clue records and no walls', ({ pid }) => {
  const session = open(pid, true);
  const { session: next } = readPresetFile(JSON.parse(writePresetFile(session, 'play')));
  const state = next.store.getState();
  expect(state.activeLayer).toBe('answer');
  expect(state.currentInputMode).toBe('border');
  expect(state.puzzle).toEqual(session.store.getState().puzzle);
  expect(state.checkAnswer()?.complete).toBe(false);
  expect(state.canUndo()).toBe(false);
  expect(url(next)).toBe(url(session));
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  expect(state.addNumber(number(b.rows[0][0], '2', 'answer'))).toBe('');
  expect(state.addLine(wall('not an edge'))).toBe('');
});

it('requires the correct edge kind, both endpoint references and the current topology', () => {
  const { s, store, check, session } = board('araf');
  for (const [id, n] of [['a|b', '1'], ['cell-0-0', '3'], ['A', '4'], ['a', '1']]) {
    expect(s.addNumber(number(id, n))).toBeTruthy();
  }
  expect(url(session)).toBe('https://puzz.link/p?araf/2/2/1341');
  expect(s.addLine({ ...wall('border / 2'), layer: 'problem' })).toBe('');
  s.setActiveLayer('answer');
  expect(s.addLine(wall('a|b'))).toBe(''); // live frame edge, cell and vertex
  expect(s.addLine({ ...wall('border / 2'), from: 'a', to: 'b|c', fromType: 'cell' })).toBe('');
  expect(s.addLine({ ...wall('border / 2'), from: 'a' })).toBe('');
  expect(s.addLine({ ...wall('border / 2'), from: 'c', to: 'a' })).toBe('');
  const first = s.addLine({ ...wall('border / 2'), from: 'a', to: 'b|c', fromType: 'vertex', toType: 'vertex' });
  expect(first).toBeTruthy();
  expect(s.addLine(wall('border / 2'))).toBe(first);
  expect(check().errors.map(e => e.failcode)).toContain('divideBorders');
  const other = s.addLine(wall('border / 6'));
  expect(other).toBeTruthy();
  expect(check().complete).toBe(true);
  s.updateLine(other, { edgeId: 'border / 2' });
  expect(check().complete).toBe(true);
  const { puzzle } = store.getState();
  for (const edit of [{ edgeId: 'edge-h-1-0' }, { from: 'vertex-0-0' }, { fromType: 'cell' as const },
    { lineTarget: 'cell' as const }, { id: 'detached' }, { from: 'a', to: 'a' }]) {
    const bad = structuredClone(puzzle);
    Object.assign(bad.answer.lines[first], edit);
    expect(check(bad).errors.map(e => e.failcode)).toContain('unavailable');
  }
  const copy = structuredClone(puzzle);
  copy.answer.lines.copy = { ...copy.answer.lines[first], id: 'copy' };
  expect(check(copy).errors.map(e => e.failcode)).toContain('unavailable');
  s.undo();
  expect(check().complete).toBe(false);
  s.redo();
  expect(store.getState().puzzle).toEqual(puzzle);
});

it('updates only affected strokes on marking a hole and restores the exact IDs in a single undo step', () => {
  const { s, store, session } = board('fivecells');
  const mark = s.addNumber(number('cell-0-0', '2'));
  expect(mark).toBeTruthy();
  s.setActiveLayer('answer');
  const first = s.addLine(wall('border / 1'));
  const second = s.addLine(wall('border / 6'));
  const third = s.addLine(wall('border / 7'));
  expect([first, second, third].every(Boolean)).toBe(true);
  const before = store.getState().puzzle;
  s.setActiveLayer('problem');
  s.updateNumber(mark, '#');
  const after = store.getState().puzzle;
  expect(after.problem.numbers[mark].value).toBe('#');
  expect(after.answer.lines).toEqual({ [third]: before.answer.lines[third] });
  expect(url(session)).toBe('https://puzz.link/p?fivecells/2/2/a7b');
  s.undo();
  expect(store.getState().puzzle).toEqual(before);
  s.redo();
  expect(store.getState().puzzle).toEqual(after);
  s.setActiveLayer('answer');
  expect(s.addLine(wall('border / 1'))).toBe('');
  expect(s.addLine(wall('border / 6'))).toBe('');
  s.setActiveLayer('problem');
  s.updateNumber(mark, '3');
  s.setActiveLayer('answer');
  expect(s.addLine(wall('border / 1'))).toBeTruthy();
});

it('keeps compass order, unknown sides and literal zero separate, even with a board-shaped cell ID', () => {
  const { s, session, store, check } = board('compass');
  const id = s.addNumber(number('cell-0-0', '0,?,2,2'));
  expect(id).toBeTruthy();
  expect(url(session)).toBe('https://puzz.link/p?compass/2/2/g022.h');
  expect(check().complete).toBe(true);
  for (const invalid of ['0', '1,2,3', '1,2,3,4,5', '0,01,2,3', '-1,0,?,0', ',1,1,1', '4096,?,?,?', 'A,B,C,D']) {
    s.updateNumber(id, invalid);
    expect(store.getState().puzzle.problem.numbers[id].value).toBe('0,?,2,2');
    expect(s.addNumber(number('a', invalid))).toBe('');
  }
  s.updateNumber(id, '0,2,2,?');
  expect(check().errors.map(e => e.failcode)).toContain('divideCompass');
  const { grid, problem } = solverBoard(store.getState());
  const n = Object.values(problem.numbers)[0];
  problem.numbers.second = { ...n, id: 'second' };
  expect(() => solverKitUrl('compass', grid, problem)).toThrow(UnsupportedSolverInput);
});

it('preserves NIKOJI case and the difference between circles, numbers and arrow endpoints', () => {
  for (const [pid, values, body] of [
    ['nikoji', ['A', 'Z', 'a', 'z'], '1-1a-1b-34'],
    ['sashigane', ['↑', '→', '?', '17'], 'gj.-11'],
  ] as const) {
    const { s, session } = board(pid);
    for (const [i, id] of ['a|b', 'cell-0-0', 'A', 'a'].entries()) {
      expect(s.addNumber(number(id, values[i]))).toBeTruthy();
    }
    expect(s.addNumber(number('cell-9-9', values[0]))).toBe('');
    expect(s.addNumber(number('a', '0'))).toBe('');
    expect(url(session)).toBe('https://puzz.link/p?' + pid + '/2/2/' + body);
  }
});

it('requires positive SDK evidence for every playable interior side, even in a single room', () => {
  const { session } = board('fourcells');
  const { grid, problem } = solverBoard(session.store.getState());
  const sides = [[2,1],[1,2],[3,2],[2,3]].map(([x, y]) => ({ x, y, color: 'green', item: 'cross' }));
  const solve = (data: typeof sides, solutions: KitResult['solutions'] = '1') =>
    solverKitResult('fourcells', grid, problem, { engine: 'cspuz', kind: 'fourcells', status: 'ok', solutions,
      answerKind: solutions === '1' ? 'full' : 'common', elapsedMs: 0, raw: { board: { width: 2, height: 2, data } } });
  expect(solve(sides).status).toBe('solved');
  expect(solve(sides.slice(1), '2+').status).toBe('multiple');
  for (const bad of [[], sides.slice(1), [...sides, sides[0]],
    ...[{ x: 0 }, { x: 1 }, { x: 1.5 }, { item: 'boldWall' }, { item: 'dot' }, { color: 'black' }]
      .map(change => [{ ...sides[0], ...change }, ...sides.slice(1)])]) {
    expect(() => solve(bad)).toThrow(InvalidSolverOutput);
  }
});
