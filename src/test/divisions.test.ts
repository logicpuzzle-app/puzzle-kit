import { board, open, rotateFixture, url } from './roomFixture';
import { expect, it } from 'vitest';
import { lattice } from '../constraints/helpers/lattice';
import { divisions } from '../constraints/schemas/divisions';
import { solverKitResult, type KitResult, InvalidSolverOutput } from '../solver/sdkResult';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { solverSlots } from '../solver/gridSlots';
import { solverBoard } from '../rule-kit/solverBoard';
import { solverKitUrl, UnsupportedSolverInput } from '../solver/sdkInput';
import { createEmptyElements } from '../store/slices/elements/state';

const base = { layer: 'problem' as const, color: '#000000', size: 'large' as const };
const number = (cellId: string, value: string, layer: 'answer' | 'problem' = 'problem') =>
  ({ ...base, position: 'center' as const, cellId, layer, value });
const wall = (edgeId: string) => ({
  edgeId, layer: 'answer' as const, lineTarget: 'wall' as const, style: 'solid' as const,
  thickness: 'normal' as const, color: '#000000',
});

it.each(divisions)('opens $pid as a standalone preset, preserving printed clues and no player walls', ({ pid }) => {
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

it('encodes the two alphabets and validates holes against the letter palette', () => {
  for (const [pid, letters, body] of [
    ['tetrominous', ['I', 'O', 'T', '#'], '024c'],
    ['pentominous', ['F', 'Y', 'Z', '#'], '0abc'],
  ] as const) {
    const { s, session, check } = board(pid);
    for (const [i, id] of ['a|b', 'cell-0-0', 'A', 'a'].entries()) {
      expect(s.addNumber(number(id, letters[i]))).toBeTruthy();
    }
    for (const bad of ['?', 'i', 'J', 'Q', '1', 'IO', 'unused', pid === 'tetrominous' ? 'X' : 'O']) {
      expect(s.addNumber(number('a', bad))).toBe('');
    }
    expect(url(session)).toBe('https://puzz.link/p?' + pid + '/2/2/' + body);
    expect(check().complete).toBe(false);
  }
  const { s, check } = board('tetrominous');
  const id = s.addNumber(number('cell-0-0', 'O'));
  expect(check().complete).toBe(true);
  s.updateNumber(id, 'T');
  expect(check().errors.map(e => e.failcode)).toContain('divideTetromino');
  s.undo();
  expect(check().complete).toBe(true);
});

it('keeps given boundaries independent when replacing a stroke, undoing and creating an excluded cell', () => {
  const { s, store, session, check } = board('pentominous');
  const given = (edgeId: string) => ({ ...wall(edgeId), layer: 'problem' as const });
  s.setActiveLayer('answer');
  const first = s.addLine(wall('border / 1'));
  const second = s.addLine(wall('border / 6'));
  const third = s.addLine(wall('border / 7'));
  expect([first, second, third].every(Boolean)).toBe(true);
  const original = store.getState().puzzle;
  s.setActiveLayer('problem');
  expect(s.addLine(given('a|b'))).toBe('');
  expect(s.addLine(given('edge-h-1-0'))).toBe('');
  const printed = s.addLine(given('border / 1'));
  expect(printed).toBeTruthy();
  expect(s.addLine(given('border / 1'))).toBe(printed);
  const updated = store.getState().puzzle;
  expect(updated.answer.lines[first]).toBeUndefined();
  expect(updated.problem.lines[printed].edgeId).toBe('border / 1');
  expect(check().errors.map(e => e.failcode)).not.toContain('unavailable');
  s.undo();
  expect(store.getState().puzzle).toEqual(original);
  s.redo();
  expect(store.getState().puzzle).toEqual(updated);
  s.setActiveLayer('answer');
  expect(s.addLine(wall('border / 1'))).toBe('');
  s.updateLine(second, { edgeId: 'border / 1' });
  expect(store.getState().puzzle).toEqual(updated);
  s.setActiveLayer('problem');
  expect(s.addNumber(number('cell-0-0', '#'))).toBeTruthy();
  const after = store.getState().puzzle;
  expect(after.problem.lines).toEqual({});
  expect(after.answer.lines).toEqual({ [third]: original.answer.lines[third] });
  expect(s.addLine(given('border / 1'))).toBe('');
  s.undo();
  expect(store.getState().puzzle).toEqual(updated);
  const duplicate = structuredClone(updated);
  duplicate.answer.lines[first] = original.answer.lines[first];
  expect(check(duplicate).errors.map(e => e.failcode)).toContain('unavailable');
  for (const change of [{ id: 'other' }, { edgeId: 'edge-v-0-1' }, { layer: 'answer' }, { from: 'a' }]) {
    const bad = structuredClone(updated);
    Object.assign(bad.problem.lines[printed], change);
    expect(check(bad).errors.map(e => e.failcode)).toContain('unavailable');
  }
  const { session: next } = readPresetFile(JSON.parse(writePresetFile(session, 'play')));
  expect(next.store.getState().puzzle).toEqual(updated);
  expect(url(next)).toBe(url(session));
});

it('requires the public SDK to echo each printed wall exactly once and omits it from player ink', () => {
  const { session } = board('tetrominous');
  const grid = { ...solverBoard(session.store.getState()).grid, rows: 3, cols: 3, marginLeft: 1, marginTop: 2 };
  const slots = solverSlots(grid);
  const problem = createEmptyElements();
  // TTT / LT# / LLL. One of the three T-L borders is a given.
  const printed = 'clue 1';
  problem.lines[printed] = { ...wall(slots.edge('h', 1, 0)), layer: 'problem', id: printed };
  problem.numbers.skip = { ...number(slots.cell(1,2),'#'), id: 'skip' };
  const fixed = { x:1, y:2, color:'black', item:'boldWall' };
  const crosses = [[2,1],[4,1],[2,5],[4,5],[1,4],[3,2]].map(([x,y]) => ({ x, y, color:'green', item:'cross' }));
  const walls = [[2,3],[3,4]].map(([x,y]) => ({ x, y, color:'green', item:'boldWall' }));
  const rest = [...crosses,...walls];
  const output = (data: typeof rest) => solverKitResult('tetrominous', grid, problem,
    { engine: 'cspuz', kind: 'tetrominous', status: 'ok', solutions: '1',
      answerKind: 'full', elapsedMs: 0, raw: { board: { width: 3, height: 3, data } } });
  const result = output([fixed, ...rest]);
  expect(result.status).toBe('solved');
  expect(Object.values(result.answer!.lines).map(line => line.edgeId)).toEqual([slots.edge('v',1,1), slots.edge('h',2,1)]);
  const green = { ...fixed, color: 'green' };
  for (const invalid of [rest, [fixed, fixed, ...rest], [fixed, green, ...rest], [green, ...rest],
    [{ ...fixed, item: 'cross' }, ...rest], [{ ...fixed, x: 90 }, ...rest], [fixed,...rest.slice(1)],
    [fixed, { ...green, x: 4, y: 3 }, ...rest]]) {
    expect(() => output(invalid)).toThrow(InvalidSolverOutput);
  }
  const bad = structuredClone(problem);
  bad.lines[printed].id = 'other';
  expect(() => solverKitUrl('tetrominous', grid, bad)).toThrow(UnsupportedSolverInput);
});

it('keeps adjacent and separated run lists, singletons and unknowns distinct', () => {
  const { s, check, session } = board('lohkous');
  expect(s.addLine({ ...wall('border / 1'), layer: 'problem' })).toBe('');
  for (const bad of ['0','00','-1','1 2','1,2','12a','123456789?','２']) {
    expect(s.addNumber(number('a',bad))).toBe('');
  }
  const first = s.addNumber(number('cell-0-0','?'));
  expect(check().complete).toBe(true);
  expect(url(session)).toMatch(/lohkous\/2\/2\/a0$/);
  s.updateNumber(first,'12?');
  expect(check().errors.map(e => e.failcode)).toContain('divideRuns');
  expect(s.addNumber(number('A','3'))).toBeTruthy();
  expect(url(session)).toMatch(/lohkous\/2\/2\/a120a3$/);
  s.removeNumber(first);
  expect(s.addNumber(number('a|b','1'))).toBeTruthy();
  expect(url(session)).toMatch(/lohkous\/2\/2\/1b3$/);
});

it('reprojects a letter and a printed border after moving both while retaining all entity IDs', () => {
  const { session, s, store } = board('tetrominous');
  const record = s.addNumber(number('a|b', 'O'));
  const side = s.addLine({ ...wall('border / 2'), layer: 'problem' });
  expect(url(session)).toMatch(/\/2i0g$/);
  const topology = rotateFixture(s.topology!);
  store.setState({ topology });
  expect(url(session)).toMatch(/\/i208$/);
  expect(store.getState().puzzle.problem.numbers[record].cellId).toBe('a|b');
  expect(store.getState().puzzle.problem.lines[side].edgeId).toBe('border / 2');
  const broken = structuredClone(topology);
  broken.edges.delete('border / 2');
  store.setState({ topology: broken });
  expect(() => url(session)).toThrow();
});

it('reads the live placement of the signs and hole and never forwards an unspecified sign to solver-kit', () => {
  const { s, store, session, check } = board('narrowfence');
  const mark = s.addNumber(number('a|b', '○'));
  const hole = s.addNumber(number('a', '#'));
  expect(mark && hole).toBeTruthy();
  for (const bad of ['1', 'circle', '⚪', '□△', '●', '◆', '○ ']) expect(s.addNumber(number('A', bad))).toBe('');
  expect(url(session)).toMatch(/narrow\/2\/2\/1i2$/);
  expect(check().complete).toBe(true); // the only room is an L with no internal walls
  s.updateNumber(mark, '?');
  expect(check().complete).toBe(true);
  expect(() => url(session)).toThrow(UnsupportedSolverInput);
  expect(() => url(session)).toThrow(/question marks/);
  const { session: restored } = readPresetFile(JSON.parse(writePresetFile(session, 'play')));
  expect(restored.store.getState().puzzle).toEqual(store.getState().puzzle);
  expect(() => url(restored)).toThrow(UnsupportedSolverInput);
  s.undo();
  expect(url(session)).toMatch(/narrow\/2\/2\/1i2$/);
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/narrow\/2\/2\/i1g$/);
  expect(store.getState().puzzle.problem.numbers[mark].cellId).toBe('a|b');
  expect(store.getState().puzzle.problem.numbers[hole].cellId).toBe('a');
});

it('checks the complete SDK mask without adding player walls on the edge of a hole', () => {
  const { s, store } = board('narrowfence');
  const mark = s.addNumber(number('a|b', '△'));
  s.addNumber(number('a', '#'));
  const sides = [[2,1],[1,2],[3,2],[2,3]].map(([x, y], i) => ({ x, y, color: 'green', item: i < 2 ? 'cross' : 'boldWall' }));
  const solve = (data: typeof sides, solutions: KitResult['solutions'] = '1', kind = 'narrowfence') => {
    const { grid, problem } = solverBoard(store.getState());
    return solverKitResult('narrowfence', grid, problem, { engine: 'cspuz', kind, status: 'ok', solutions,
      answerKind: solutions === '1' ? 'full' : 'common', elapsedMs: 0, raw: { board: { width: 2, height: 2, data } } });
  };
  expect(solve(sides)).toMatchObject({ status: 'solved', answer: { lines: {} } });
  expect(solve(sides.slice(0, 3), '2+')).toEqual({ success: false, status: 'multiple', time: 0, solutionCount: 2 });
  for (const bad of [sides.slice(0, 3), [...sides, sides[3]], [...sides.slice(0, 3), { ...sides[3], item: 'cross' }]]) {
    expect(() => solve(bad)).toThrow(InvalidSolverOutput);
  }
  expect(() => solve(sides, '1', 'nikoji')).toThrow(InvalidSolverOutput);
  s.updateNumber(mark, '?');
  expect(() => solve(sides)).toThrow(InvalidSolverOutput);
});

it('removes only the sides at a new Narrowfence hole, preserving surviving IDs across undo and redo', () => {
  const { s, store } = board('narrowfence');
  const mark = s.addNumber(number('cell-0-0', '◇'));
  s.setActiveLayer('answer');
  const ids = ['border / 1', 'border / 6', 'border / 7'].map(edge => s.addLine(wall(edge)));
  expect(ids.every(Boolean)).toBe(true);
  const before = store.getState().puzzle;
  s.setActiveLayer('problem');
  s.updateNumber(mark, '#');
  const after = store.getState().puzzle;
  expect(after.answer.lines).toEqual({ [ids[2]]: before.answer.lines[ids[2]] });
  s.undo();
  expect(store.getState().puzzle).toEqual(before);
  s.redo();
  expect(store.getState().puzzle).toEqual(after);
  s.setActiveLayer('answer');
  expect(s.addLine(wall('border / 6'))).toBe('');
});

it('keeps La Paz borders when placing a clue over shading, with a single reversible edit', () => {
  const { s, store, session, check } = board('lapaz');
  const shade = (cellId: string) => ({ cellId, color: '#000000', layer: 'answer' as const });
  const zero = s.addNumber(number('a|b', '0'));
  const question = s.addNumber(number('a', '?'));
  expect(zero && question).toBeTruthy();
  expect(url(session)).toMatch(/lapaz\/2\/2\/0h\.$/);
  expect(s.addNumber(number('A', '#'))).toBe('');
  expect(s.addSurface({ ...shade('A'), layer: 'problem' })).toBe('');
  s.setActiveLayer('answer');
  for (const cell of ['a|b', 'a', 'border / 2', 'cell-1-1']) expect(s.addSurface(shade(cell))).toBe('');
  expect(s.addSurface({ ...shade('A'), displayMode: 'dot' })).toBe('');
  expect(s.addSurface({ ...shade('A'), color: '#008000' })).toBe('');
  const left = s.addLine(wall('border / 2'));
  const right = s.addLine(wall('border / 6'));
  expect(left && right).toBeTruthy();
  expect(check().complete).toBe(true);
  const black = s.addSurface(shade('A'));
  expect(black).toBeTruthy();
  expect(check().errors.map(e => e.failcode)).toContain('divideDomino');
  const before = store.getState().puzzle;
  s.setActiveLayer('problem');
  const extra = s.addNumber(number('A', '?'));
  const after = store.getState().puzzle;
  expect(after.problem.numbers[extra].value).toBe('?');
  expect(after.answer.surfaces).toEqual({});
  expect(after.answer.lines).toEqual(before.answer.lines);
  expect(check().complete).toBe(true);
  s.undo();
  expect(store.getState().puzzle).toEqual(before);
  for (const edit of [{ cellId: 'cell-1-1' }, { id: 'elsewhere' }, { displayMode: 'dot' }, { layer: 'problem' }]) {
    const bad = structuredClone(before);
    Object.assign(bad.answer.surfaces[black], edit);
    expect(check(bad).errors.map(e => e.failcode)).toContain('unavailable');
  }
  const covered = structuredClone(before);
  covered.answer.surfaces[black].cellId = 'a';
  expect(check(covered).errors.map(e => e.failcode)).toContain('divideWhiteClue');
  s.redo();
  expect(store.getState().puzzle).toEqual(after);
  const { session: reopened } = readPresetFile(JSON.parse(writePresetFile(session, 'play')));
  expect(reopened.store.getState().puzzle).toEqual(after);
  expect(reopened.store.getState().checkAnswer()?.complete).toBe(true);
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/lapaz\/2\/2\/\.\.g0$/);
});

it('requires one La Paz report per empty center and interior side with no mixing of the two', () => {
  const { s, store } = board('lapaz');
  s.addNumber(number('a|b', '0'));
  s.addNumber(number('a', '?'));
  const { grid, problem } = solverBoard(store.getState());
  const data = [[3,1], [1,3], [2,1], [2,3], [1,2], [3,2]].map(([x, y], i) =>
    ({ x, y, color: 'green', item: i < 2 ? 'dot' : i < 4 ? 'cross' : 'boldWall' }));
  const solve = (items: typeof data, common = false, kind = 'lapaz') =>
    solverKitResult('lapaz', grid, problem, { engine: 'cspuz', kind, status: 'ok', elapsedMs: 1,
      solutions: common ? '2+' : '1', answerKind: common ? 'common' : 'full',
      raw: { board: { width: 2, height: 2, data: items } } });
  const answer = solve(data).answer!;
  expect(Object.values(answer.lines)).toHaveLength(2);
  expect(answer.surfaces).toEqual({});
  expect(Object.values(solve(data.slice(0, 1), true).partialAnswer!.surfaces))
    .toMatchObject([{ displayMode: 'dot', cellId: solverSlots(grid).cell(0, 1) }]);
  const black = { ...data[0], item: 'block' };
  expect(Object.values(solve([black], true).partialAnswer!.surfaces)[0].displayMode).toBeUndefined();
  expect(() => solve(data, false, 'narrowfence')).toThrow(InvalidSolverOutput);
  for (const bad of [data.slice(1), data.slice(0, 5), [...data, data[0]], [black, ...data.slice(1)]]) {
    expect(() => solve(bad)).toThrow(InvalidSolverOutput);
  }
  for (const mark of [{ ...black, x: 1 }, { ...black, y: 3 }, { ...black, item: 'cross' },
    { ...black, x: 2 }, { ...data[4], item: 'dot' }]) {
    expect(() => solve([mark], true)).toThrow(InvalidSolverOutput);
  }
});

it('preserves the number and gray background separately across edits, rotation and reload', () => {
  const { s, store, check, session } = board('dbchoco');
  const gray = (cellId: string) => ({ cellId, color: '#d4d4d4', layer: 'problem' as const });
  const mark = s.addSurface(gray('a|b'));
  const clue = s.addNumber(number('a|b', '1'));
  const q = s.addNumber(number('cell-0-0', '?'));
  expect(mark && clue && q).toBeTruthy();
  expect(s.addSurface(gray('A'))).toBeTruthy();
  expect(s.addNumber(number('a', '0'))).toBe('');
  expect(s.addSurface(gray('border / 2'))).toBe('');
  expect(s.addSurface(gray('cell-1-0'))).toBe('');
  expect(s.addSurface({ ...gray('a'), color: '#000000' })).toBe('');
  expect(s.addSurface({ ...gray('a'), displayMode: 'dot' })).toBe('');
  expect(s.addLine({ ...wall('border / 2'), layer: 'problem' })).toBe('');
  expect(url(session)).toMatch(/dbchoco\/2\/2\/k1\.h$/);
  s.setActiveLayer('answer');
  expect(s.addSurface({ ...gray('a'), layer: 'answer' })).toBe('');
  expect(s.addLine(wall('border / 2')) && s.addLine(wall('border / 6'))).toBeTruthy();
  expect(check().complete).toBe(true);
  const before = store.getState().puzzle;
  s.setActiveLayer('problem');
  s.removeSurface(mark);
  const after = store.getState().puzzle;
  expect(after.problem.numbers).toEqual(before.problem.numbers);
  expect(after.answer).toEqual(before.answer);
  expect(check().errors.map(e => e.failcode)).toContain('divideHalves');
  s.undo();
  expect(store.getState().puzzle).toEqual(before);
  s.redo();
  expect(store.getState().puzzle).toEqual(after);
  s.undo();
  s.updateNumber(clue, '2');
  expect(check().errors.map(e => e.failcode)).toContain('divideHalfArea');
  s.undo();
  const { session: reopened } = readPresetFile(JSON.parse(writePresetFile(session, 'play')));
  expect(reopened.store.getState().puzzle).toEqual(before);
  for (const edit of [{ cellId: 'cell-1-0' }, { id: 'elsewhere' }, { color: '#000000' },
    { displayMode: 'dot' }, { layer: 'answer' }, { cellId: 'A' }]) {
    const bad = structuredClone(before);
    Object.assign(bad.problem.surfaces[mark], edit);
    expect(check(bad).errors.map(e => e.failcode)).toContain('unavailable');
  }
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/dbchoco\/2\/2\/ah\.1$/);
});

it('orders Sendai clues by province and never counts a printed border twice', () => {
  const { s, store, check, session } = board('sendai');
  const fixed = (id: string) => ({ ...wall(id), layer: 'problem' as const });
  expect(s.addLine(fixed('border / 1'))).toBeTruthy();
  expect(check().errors.map(e => e.failcode)).toContain('divideProvince');
  expect(() => url(session)).toThrow();
  const given = s.addLine(fixed('border / 7'));
  expect(given).toBeTruthy();
  expect(s.addNumber(number('cell-0-0','2'))).toBeTruthy();
  expect(s.addNumber(number('A','?'))).toBeTruthy();
  expect(url(session)).toMatch(/sendai\/2\/2\/o0\.2$/);
  expect(check().errors.map(e => e.failcode)).toContain('divideCities');
  const duplicate = s.addNumber(number('a|b','2'));
  expect(duplicate).toBeTruthy();
  expect(() => url(session)).toThrow();
  s.undo();
  s.setActiveLayer('answer');
  expect(s.addLine(wall('border / 1'))).toBe('');
  const city = s.addLine(wall('border / 2'));
  expect(city).toBeTruthy();
  expect(check().errors.map(e => e.failcode)).toContain('divideNeighbour');
  expect(s.addLine(wall('border / 6'))).toBeTruthy();
  expect(check().complete).toBe(true);
  const before = store.getState().puzzle;
  s.setActiveLayer('problem');
  expect(s.addLine(fixed('border / 2'))).toBeTruthy();
  const after = store.getState().puzzle;
  expect(after.answer.lines[city]).toBeUndefined();
  expect(after.problem.lines[given]).toEqual(before.problem.lines[given]);
  s.undo();
  expect(store.getState().puzzle).toEqual(before);
  s.redo();
  expect(store.getState().puzzle).toEqual(after);
  s.undo();
  const { session: reopened } = readPresetFile(JSON.parse(writePresetFile(session, 'play')));
  expect(reopened.store.getState().puzzle).toEqual(before);
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/sendai\/2\/2\/o02\.$/);
});

it('requires both printed Sendai passes and one decision per player side from solver-kit', () => {
  const { s, store } = board('sendai');
  for (const id of ['border / 1', 'border / 7']) s.addLine({ ...wall(id), layer: 'problem' });
  s.addNumber(number('A','?'));
  s.addNumber(number('cell-0-0','2'));
  const { grid, problem } = solverBoard(store.getState());
  const printed = [1,3].map(y => ({ x: 2, y, color: 'black', item: 'boldWall' }));
  const cities = [1,3].map(x => ({ x, y: 2, color: 'green', item: 'boldWall' }));
  const all = [...printed, ...cities, ...printed];
  const solve = (data: typeof all, kind = 'sendai', partial = false) =>
    solverKitResult('sendai', grid, problem, { engine: 'cspuz', kind, status: 'ok', elapsedMs: 1,
      solutions: partial ? '2+' : '1', answerKind: partial ? 'common' : 'full',
      raw: { board: { width: 2, height: 2, data } } });
  expect(Object.values(solve(all).answer!.lines)).toHaveLength(2);
  expect(Object.values(solve([cities[1]], 'sendai', true).partialAnswer!.lines)).toHaveLength(1);
  expect(() => solve(all, 'dbchoco')).toThrow(InvalidSolverOutput);
  for (const bad of [all.slice(1), all.slice(0, 2), [...all, printed[1]], [...all, cities[0]],
    [...printed, ...printed, cities[0], cities[0]], [...all, { ...printed[0], color: 'green' }]]) {
    expect(() => solve(bad)).toThrow(InvalidSolverOutput);
  }
});
