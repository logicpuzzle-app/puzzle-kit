import { board, open, rotateFixture, url } from './roomFixture';
import { solverSlots } from '../solver/gridSlots';
import { expect, it } from 'vitest';
import { roomLoops } from '../constraints/schemas/roomLoops';
import { solverKitResult, type KitResult, InvalidSolverOutput } from '../solver/sdkResult';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { solverBoard } from '../rule-kit/solverBoard';
import { solverKitUrl, UnsupportedSolverInput } from '../solver/sdkInput';

const base = { layer: 'problem' as const, color: '#000000', size: 'large' as const };
const number = (cellId: string, value: string, layer: 'answer' | 'problem' = 'problem') =>
  ({ ...base, position: 'center' as const, cellId, layer, value });
const wall = (edgeId: string) => ({
  edgeId, layer: 'problem' as const, lineTarget: 'wall' as const, style: 'solid' as const,
  thickness: 'normal' as const, color: '#000000',
});

const path = (from: string, to: string) => ({
  from, to, lineTarget: 'cell' as const, fromType: 'cell' as const, toType: 'cell' as const, layer: 'answer' as const,
  color: '#008000', style: 'solid' as const, thickness: 'normal' as const,
});

it.each(roomLoops)('reopens $pid with no answers and exactly the same SDK input', ({ pid, checks }) => {
  const session = open(pid, true);
  const { session: next } = readPresetFile(JSON.parse(writePresetFile(session, 'play')));
  const s = next.store.getState();
  expect(s.activeLayer).toBe('answer');
  expect(s.currentInputMode).toBe('line');
  expect(s.canUndo()).toBe(false);
  expect(s.puzzle).toEqual(session.store.getState().puzzle);
  const result = s.checkAnswer()!;
  expect(result.complete).toBe(false);
  expect(result.errors.some(e => checks.includes(e.failcode))).toBe(true);
  expect(url(next)).toBe(url(session));
});

it('keeps a printed Country Road zero unrestricted, with the original record and kind', () => {
  const { session, s, store, check } = board('country');
  const left = s.addNumber(number('a|b', '0'));
  expect(left).toBeTruthy();
  expect(url(session)).toBe('https://puzz.link/p?country/2/2/00.');
  expect(s.addLine(wall('border / 1'))).toBeTruthy();
  expect(url(session)).toMatch(/\/g0\.$/);
  expect(s.addLine(wall('border / 7'))).toBeTruthy();
  expect(s.addNumber(number('cell-0-0', '2'))).toBeTruthy();
  expect(url(session)).toMatch(/\/o0\.2$/);
  const view = solverBoard(store.getState());
  expect(store.getState().puzzle.problem.numbers[left].value).toBe('0');
  s.setActiveLayer('answer');
  const ids = ['a|b', 'cell-0-0', 'a', 'A'];
  const records = ids.map((id, n) => s.addLine(path(id, ids[(n + 1) % 4])));
  expect(records.every(Boolean)).toBe(true);
  const puzzle = store.getState().puzzle;
  expect(check().complete).toBe(true);
  s.undo();
  expect(check().complete).toBe(false);
  s.redo();
  expect(store.getState().puzzle).toEqual(puzzle);
  for (const patch of [{ from: 'cell-1-1' }, { fromType: 'vertex' as const }, { lineTarget: 'wall' as const },
    { layer: 'problem' as const }, { id: 'a|b' }, { edgeId: 'a|b' }]) {
    const bad = structuredClone(puzzle);
    Object.assign(bad.answer.lines[records[0]], patch);
    expect(check(bad).errors.map(e => e.failcode)).toContain('unavailable');
  }
  s.setActiveLayer('problem');
  s.removeNumber(left);
  expect(view.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/\/o0g2$/);
});

it('uses current positions when a cell, vertex and edge share one identifier', () => {
  const { session, s, store } = board('moonsun');
  const symbol = s.addSymbol({ ...base, cellId: 'a|b', pointType: 'cell', symbolType: 'circle', rotation: 0 });
  const record = s.addLine(wall('border / 2'));
  expect(url(session)).toMatch(/\/0g90$/);
  const before = solverBoard(store.getState());
  const topology = rotateFixture(s.topology!);
  store.setState({ topology });
  expect(before.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/\/0809$/);
  const { problem } = store.getState().puzzle;
  expect(problem.symbols[symbol].cellId).toBe('a|b');
  expect(problem.lines[record].edgeId).toBe('border / 2');
  const broken = structuredClone(topology);
  broken.edges.delete('border / 2');
  store.setState({ topology: broken });
  expect(() => url(session)).toThrow();
});

it('refuses duplicate room clues, frame strokes, stale cells and foreign symbols', () => {
  const { s, store } = board('detour');
  s.addNumber(number('a|b', '0'));
  const { grid, problem } = solverBoard(store.getState());
  expect(solverKitUrl('detour', grid, problem)).toMatch(/\/000$/);
  const refuse = (input: typeof problem) => expect(() => solverKitUrl('detour', grid, input)).toThrow(UnsupportedSolverInput);
  const [clue] = Object.values(problem.numbers);
  const ids = Object.keys(problem.roomMap!);
  for (const cellId of [clue.cellId, ids.find(id => id !== clue.cellId)!, 'cell-99-99']) {
    refuse({ ...problem, numbers: { ...problem.numbers, bad: { ...clue, id: 'bad', cellId } } });
  }
  const frame = solverSlots(grid).edge('h', 0, 0);
  refuse({ ...problem, lines: { bad: { ...wall(frame), id: 'bad' } } });
  refuse({ ...problem, symbols: { hint: { ...base, id: 'hint', cellId: clue.cellId,
    pointType: 'cell', symbolType: 'circle', rotation: 0 } } });
});

const green = (x: number, y: number, item = 'line') => ({ x, y, item, color: 'green' });
const ring = [green(2,1), green(2,3), green(1,2), green(3,2)];
const sdk = (kind: string, data = ring): KitResult => ({
  kind, status: 'ok', solutions: '1', answerKind: 'full', engine: 'cspuz', elapsedMs: 1,
  raw: { board: { width: 2, height: 2, data } },
});

it('accepts exactly the reported lines and refuses incomplete, contradictory and misidentified results', () => {
  const { s, store, check } = board('country');
  s.addNumber(number('a|b', '4'));
  const view = solverBoard(store.getState());
  const read = (result: KitResult) => view.result(solverKitResult('country', view.grid, view.problem, result));
  const result = sdk('country_road');
  const answer = read(result).answer!;
  expect(check({ ...store.getState().puzzle, answer }).complete).toBe(true);
  expect(Object.values(answer.lines)).toContainEqual(expect.objectContaining(path('a|b', 'cell-0-0')));
  expect(read({ ...result, answerKind: 'example', solutions: '2+' }).partialAnswer).toBeUndefined();
  expect(read({ ...sdk('country_road', [ring[0]]), answerKind: 'common', solutions: '2+' }).status).toBe('multiple');
  expect(() => read(sdk('country'))).toThrow(InvalidSolverOutput);
  for (const data of [ring.slice(1), [...ring, ring[0]], [...ring, green(1,1,'dot')],
    [green(0,1), ...ring.slice(1)], [green(2,1,'cross'), ...ring.slice(1)]]) {
    expect(() => read(sdk('country_road', data))).toThrow(InvalidSolverOutput);
  }
});

it('requires positive or negative SDK information at every Yajilin cell and unshaded side', () => {
  const { s } = board('yajilin-regions');
  const { grid, problem } = solverBoard(s);
  const read = (data: typeof ring) => solverKitResult('yajilin-regions', grid, problem, sdk('yajilin_regions', data));
  const dots = [green(1,1,'dot'), green(1,3,'dot'), green(3,1,'dot'), green(3,3,'dot')];
  expect(read([...ring, ...dots]).status).toBe('solved');
  expect(() => read([...ring, ...dots.slice(1)])).toThrow(InvalidSolverOutput);
  expect(() => read([...ring, ...dots, dots[0]])).toThrow(InvalidSolverOutput);
  expect(() => read([...ring, ...dots.slice(1), green(1,1,'block')])).toThrow(InvalidSolverOutput);
});

it('rejects a full but empty Nagenawa board even if all edge reports are present', () => {
  const { s } = board('nagenawa');
  const { grid, problem } = solverBoard(s);
  const empty = sdk('nagenawa', ring.map(item => ({ ...item, item: 'cross' })));
  expect(() => solverKitResult('nagenawa', grid, problem, empty)).toThrow(InvalidSolverOutput);
});

it('keeps diagonals and sides on their original records when their positions move', () => {
  const { session, s, store, check } = board('nanameguri');
  expect(url(open('nanameguri',true))).toMatch(/\/v5icvqos002k64060$/);
  const mark = { ...base, cellId: 'a|b', pointType: 'cell' as const, symbolType: 'diagonal-backslash' as const, rotation: 0 };
  expect(s.addSymbol({ ...mark, pointType: 'vertex' })).toBe('');
  expect(s.addSymbol({ ...mark, rotation: 90 })).toBe('');
  expect(s.addSymbol({ ...mark, cellId: 'cell-1-1' })).toBe('');
  expect(s.addSymbol({ ...mark, symbolType: 'circle' })).toBe('');
  const record = s.addLine(wall('border / 2'));
  expect(() => url(session)).toThrow(/separate/);
  const id = s.addSymbol(mark);
  expect(id).toBeTruthy();
  expect(url(session)).toMatch(/\/0g90$/);
  const before = solverBoard(store.getState());
  expect(s.addSymbol({ ...mark, symbolType: 'diagonal-slash' })).toBe(id);
  expect(before.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/\/0gi0$/);
  s.undo();
  expect(url(session)).toMatch(/\/0g90$/);
  s.redo();
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/\/080i$/);
  const { problem } = store.getState().puzzle;
  expect(problem.symbols[id].cellId).toBe('a|b');
  expect(problem.lines[record].edgeId).toBe('border / 2');
  for (const change of [{ cellId: 'cell-1-1' }, { pointType: 'edge' }, { rotation: 90 }, { symbolType: 'circle' }]) {
    const bad = structuredClone(store.getState().puzzle);
    Object.assign(bad.problem.symbols[id],change);
    expect(check(bad).errors.map(e => e.failcode)).toContain('unavailable');
  }
  const bad = structuredClone(store.getState().puzzle);
  bad.problem.symbols.second = { ...bad.problem.symbols[id], id:'second' };
  expect(check(bad).errors.map(e => e.failcode)).toContain('unavailable');
});

it('rejects a blank loop and counts the unvisited triangle at a corner', () => {
  const { session, s, store, check } = board('nanameguri');
  const first = s.addLine(wall('border / 1'));
  expect(() => url(session)).toThrow(/separate/);
  s.addLine(wall('border / 7'));
  expect(url(session)).toMatch(/\/o000$/);
  const view = solverBoard(store.getState());
  const read = (result: KitResult) => view.result(solverKitResult('nanameguri',view.grid,view.problem,result));
  expect(() => read(sdk('nanameguri',ring.map(item => ({ ...item, item: 'cross' }))))).toThrow(InvalidSolverOutput);
  expect(() => read(sdk('nanameguri',ring.slice(1)))).toThrow(InvalidSolverOutput);
  expect(() => read(sdk('moonsun'))).toThrow(InvalidSolverOutput);
  const solved = read(sdk('nanameguri'));
  const puzzle = { ...store.getState().puzzle, answer: solved.answer! };
  expect(check(puzzle).complete).toBe(true);
  expect(puzzle.problem.lines[first].edgeId).toBe('border / 1');
  const diagonal = { ...base, id:'diagonal', cellId:'a|b', pointType:'cell' as const,
    symbolType:'diagonal-slash' as const, rotation:0 };
  puzzle.problem.symbols[diagonal.id] = diagonal;
  expect(check(puzzle).errors.map(e => e.failcode)).toContain('diagonalRooms');
  puzzle.problem.symbols[diagonal.id].symbolType = 'diagonal-backslash';
  expect(check(puzzle).errors.map(e => e.failcode)).toContain('diagonalTurn');
});

it('Rail Pool retains an ordered list and encodes each mark at its current room position', () => {
  const { s, session, store } = board('railpool');
  expect(url(open('railpool', true))).toMatch(/railpool\/4\/4\/3m13o3l1\/7cgddo0h00$/);
  for (const value of ['0','11,2','01','123456789?','1 2']) expect(s.addNumber(number('a|b',value))).toBe('');
  for (const stale of ['border / 6','cell-1-1','a|b ']) expect(s.addNumber(number(stale,'1'))).toBe('');
  expect(s.addNumber({ ...number('a|b','1'),direction:1 })).toBe('');
  const id = s.addNumber(number('a|b','1?'));
  expect(id).toBeTruthy();
  s.updateNumber(id,'#');
  expect(url(session)).toMatch(/railpool\/2\/2\/n\/00g$/);
  s.undo();
  expect(store.getState().puzzle.problem.numbers[id].value).toBe('1?');
  expect(s.addNumber(number('cell-0-0','2'))).toBeTruthy();
  const before = solverBoard(store.getState());
  expect(url(session)).toMatch(/railpool\/2\/2\/10k2\/000$/);
  store.setState({ topology:rotateFixture(s.topology!) });
  expect(before.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/railpool\/2\/2\/l2k10\/000$/);
});

it('Rail Pool checks full coverage and one unknown length per distinct missing length', () => {
  const { s, store, check } = board('railpool');
  const id = s.addNumber(number('a|b','?'));
  const view = solverBoard(store.getState());
  const read = (r:KitResult) => view.result(solverKitResult('railpool',view.grid,view.problem,r));
  const answer = read(sdk('railpool')).answer!;
  expect(check({ ...store.getState().puzzle,answer }).complete).toBe(true);
  expect(() => read(sdk('railpool',ring.slice(1)))).toThrow(InvalidSolverOutput);
  expect(() => read(sdk('doubleback'))).toThrow(InvalidSolverOutput);
  for (const value of ['1?', '2', '??']) {
    s.updateNumber(id,value);
    expect(check({ ...store.getState().puzzle,answer }).errors.map(e => e.failcode)).toContain('railLengths');
  }
  s.updateNumber(id,'#');
  const hole = solverBoard(store.getState());
  expect(() => solverKitResult('railpool',hole.grid,hole.problem,sdk('railpool'))).toThrow(InvalidSolverOutput);
  const bad = structuredClone(store.getState().puzzle);
  bad.problem.numbers.stale = { ...number('cell-9-0','2'), id:'stale' };
  expect(check({ ...bad,answer }).complete).toBe(false);
});
