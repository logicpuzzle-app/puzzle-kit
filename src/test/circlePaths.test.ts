import { expect, it } from 'vitest';
import { board, open, rotateFixture, url } from './roomFixture';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { solverBoard } from '../rule-kit/solverBoard';
import { solverKitUrl, UnsupportedSolverInput } from '../solver/sdkInput';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';

const base = { layer: 'problem' as const, color: '#000000', size: 'large' as const };
const circle = (cellId: string, symbolType: string) => ({
  ...base, cellId, symbolType, pointType: 'cell' as const, rotation: 0,
});
const number = (cellId: string, value: string) => ({ ...base, cellId, position: 'center' as const, value });
const path = (from: string, to: string) => ({
  from, to, lineTarget: 'cell' as const, fromType: 'cell' as const, toType: 'cell' as const,
  layer: 'answer' as const, color: '#008000', style: 'solid' as const, thickness: 'normal' as const,
});
const mark = (x: number, y: number, item = 'line') => ({ x, y, item, color: 'green' });
const sdk = (kind: string, data: ReturnType<typeof mark>[]): KitResult => ({
  kind, status: 'ok', solutions: '1', answerKind: 'full', engine: 'cspuz', elapsedMs: 1,
  raw: { board: { width: 2, height: 2, data } },
});

it('matches both sample encodings, including gray, zero and an open circle', () => {
  expect(url(open('coffeemilk', true))).toMatch(/coffeemilk\/5\/5\/a11a\.1a1b\.\.\.2a2c2a2c$/);
  expect(url(open('mintonette', true))).toMatch(/mintonette\/5\/5\/00g\.1g\.1h001i21j211$/);
});

it('keeps a Coffee Milk clue on its original cell through recoloring, undo and rotation', () => {
  const { s, store, session } = board('coffeemilk');
  expect(s.addSymbol(circle('cell-9-9', 'circle'))).toBe('');
  expect(s.addSymbol({ ...circle('a|b', 'circle'), pointType: 'vertex' })).toBe('');
  expect(s.addSymbol(circle('a|b', 'square'))).toBe('');
  expect(s.addNumber(number('a|b', '1'))).toBe('');
  const id = s.addSymbol(circle('a|b', 'circle'));
  expect(id).toBeTruthy();
  const white = store.getState().puzzle;
  const view = solverBoard(store.getState());
  expect(url(session)).toMatch(/coffeemilk\/2\/2\/1c$/);
  expect(s.addSymbol(circle('a|b', 'circle-gray'))).toBe(id);
  expect(view.matches(store.getState())).toBe(false);
  const gray = store.getState().puzzle;
  expect(Object.keys(gray.problem.symbols)).toEqual([id]);
  expect(url(session)).toMatch(/coffeemilk\/2\/2\/\.c$/);
  s.undo();
  expect(store.getState().puzzle).toEqual(white);
  s.redo();
  expect(store.getState().puzzle).toEqual(gray);
  const old = solverBoard(store.getState());
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(old.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/coffeemilk\/2\/2\/c\.$/);
  expect(store.getState().puzzle.problem.symbols[id].cellId).toBe('a|b');
  const { grid, problem } = solverBoard(store.getState());
  const printed = Object.values(problem.symbols)[0];
  for (const patch of [{ symbolType: 'square' }, { id: 'a|b' }, { cellId: 'cell-99-99' },
      { pointType: 'vertex' as const }, { rotation: 90 }, { layer: 'answer' as const }]) {
    const bad = { ...problem, symbols: { [printed.id]: { ...printed, ...patch } } };
    expect(() => solverKitUrl('coffeemilk', grid, bad)).toThrow(UnsupportedSolverInput);
  }
  problem.symbols.another = { ...printed, id: 'another' };
  expect(() => solverKitUrl('coffeemilk', grid, problem)).toThrow(UnsupportedSolverInput);
});

it('checks a turn at a gray circle and refuses a direct connection between black and white', () => {
  const { s, store, check, session } = board('coffeemilk');
  for (const [id, sym] of [['a|b','circle'], ['cell-0-0','circle-gray'], ['a','circle-filled']])
    expect(s.addSymbol(circle(id, sym))).toBeTruthy();
  s.setActiveLayer('answer');
  const note = { ...base, pointType: 'edge' as const, layer: 'answer' as const, rotation: 0,
    symbolType: 'cross', cellId: 'border / 1' };
  expect(s.addSymbol(note)).toBeTruthy();
  const crossed = store.getState().puzzle;
  const id = s.addLine(path('a|b', 'cell-0-0'));
  expect(id).toBeTruthy();
  expect(store.getState().puzzle.answer.symbols).toEqual({});
  s.undo();
  expect(store.getState().puzzle).toEqual(crossed);
  s.redo();
  expect(s.addLine(path('cell-0-0', 'a'))).toBeTruthy();
  expect(check().complete).toBe(true);
  const saved = store.getState().puzzle;
  const { session: again } = readPresetFile(JSON.parse(writePresetFile(session,'play')));
  expect(again.store.getState().puzzle).toEqual(saved);
  s.setActiveLayer('problem');
  s.addSymbol(circle('cell-0-0', 'circle-filled'));
  expect(check().errors.map(e => e.failcode)).toContain('coffeeNeighbors');
  s.undo();
  expect(store.getState().puzzle).toEqual(saved);
  for (const patch of [{ edgeId: 'not here' }, { fromType: 'vertex' as const }, { to: 'cell-9-9' }]) {
    const invalid = structuredClone(saved);
    Object.assign(invalid.answer.lines[id], patch);
    expect(check(invalid).errors.some(e => e.failcode === 'unavailable')).toBe(true);
  }
});

it.each(['coffeemilk','mintonette'])('%s accepts only explicit, consistent cell links from solver-kit', pid => {
  const { s, store, check } = board(pid);
  const coffee = pid === 'coffeemilk';
  if (coffee) {
    s.addSymbol(circle('a|b','circle'));
    s.addSymbol(circle('cell-0-0','circle-gray'));
    s.addSymbol(circle('a','circle-filled'));
  } else {
    for (const [id, value] of [['a|b','0'],['cell-0-0','?'],['A','?'],['a','0']])
      expect(s.addNumber(number(id, value))).toBeTruthy();
  }
  const view = solverBoard(store.getState());
  const { grid, problem } = view;
  const reports = [mark(2,1), mark(3,2,coffee ? 'line' : 'cross'), mark(1,2,'cross'), mark(2,3,coffee ? 'cross' : 'line')];
  const run = (r: KitResult) => solverKitResult(pid,grid,problem,r);
  const solved = view.result(run(sdk(pid,reports)));
  expect(solved.success).toBe(true);
  expect(Object.values(solved.answer!.lines)).toContainEqual(expect.objectContaining(path('a|b','cell-0-0')));
  expect(check({ ...store.getState().puzzle, answer: solved.answer! }).complete).toBe(true);
  expect(() => run(sdk('numlin', reports))).toThrow(InvalidSolverOutput);
  for (const input of [reports.slice(1), [...reports,reports[0]], [...reports.slice(1), mark(0,1,'cross')],
    [...reports.slice(1), mark(2,2)], [...reports.slice(1), mark(2,1,'wall')], [...reports.slice(1), mark(2,1,'cross')]])
    expect(() => run(sdk(pid,input))).toThrow(InvalidSolverOutput);
  const common = run({ ...sdk(pid,[reports[0]]), answerKind: 'common', solutions: '2+' });
  expect(common.status).toBe('multiple');
  expect(Object.keys(common.partialAnswer!.lines)).toHaveLength(1);
});

it('an open Mintonette endpoint survives a new orientation while stale or malformed counts fail', () => {
  const { s, store, session } = board('mintonette');
  for (const v of ['○','00','-1','4096','1.2']) expect(s.addNumber(number('a|b',v))).toBe('');
  expect(s.addSymbol(circle('a|b','circle'))).toBe('');
  expect(s.addNumber(number('a|b','?'))).toBeTruthy();
  expect(s.addNumber(number('a','0'))).toBeTruthy();
  expect(url(session)).toMatch(/mintonette\/2\/2\/\.h0$/);
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/mintonette\/2\/2\/0h\.$/);
  const { grid, problem } = solverBoard(store.getState());
  const first = Object.values(problem.numbers)[0];
  for (const patch of [{ id: 'a|b' }, { cellId: 'cell-99-99' }, { position: 'corner' as const },
    { angle: 1 }, { value: '4096' }, { value: '' }, { value: '01' }]) {
    const bad = { ...problem, numbers: { [first.id]: { ...first, ...patch } } };
    expect(() => solverKitUrl('mintonette', grid, bad)).toThrow(UnsupportedSolverInput);
  }
});

const tick = (x: number, y: number, data: string) => ({ x, y, color: 'green', item: { kind: 'text', data } });
const bombResult = (data: (ReturnType<typeof tick> | ReturnType<typeof mark>)[]): KitResult => ({
  ...sdk('timebomb', []), raw: { board: { width: 2, height: 2, data } },
});

it('maps a complete countdown to cell centers and requires a report for every blank', () => {
  const { session, s, store, check } = board('timebomb');
  expect(url(open('timebomb', true))).toMatch(/timebomb\/5\/5\/h0h0g0023h0000g0i201$/);
  expect(s.addNumber(number('a|b','2'))).toBeTruthy();
  expect(s.addNumber(number('A','0'))).toBeTruthy();
  expect(url(session)).toMatch(/timebomb\/2\/2\/2g0g$/);
  const view = solverBoard(store.getState());
  const read = (r: KitResult) => solverKitResult('timebomb', view.grid, view.problem, r);
  const data = [tick(3, 1, '1'), tick(3, 3, '0')];
  const result = view.result(read(bombResult(data)));
  expect(result.status).toBe('solved');
  const lines = Object.values(result.answer!.lines);
  expect(lines).toHaveLength(2);
  expect(lines).toContainEqual(expect.objectContaining(path('a|b','cell-0-0')));
  expect(lines).toContainEqual(expect.objectContaining(path('cell-0-0','a')));
  expect(check({ ...store.getState().puzzle, answer: result.answer! }).complete).toBe(true);
  for (const wrong of [
    [data[1]], [...data,data[0]], [...data,tick(1,1,'2')], [...data,mark(1,3,'dot')],
    [tick(3,1,'01'),data[1]], [tick(3,1,'1.0'),data[1]], [mark(3,1,'line'),data[1]],
    [tick(3,1,'0'),data[1]], [tick(2,1,'1'),data[1]], [tick(5,1,'1'),data[1]],
    [mark(3,1,'dot'),data[1]], [tick(3,1,'4095'),data[1]],
  ]) expect(() => read(bombResult(wrong))).toThrow(InvalidSolverOutput);
  expect(() => read(sdk('mintonette',[]))).toThrow(InvalidSolverOutput);
  const partial = (index: number) => read({ ...bombResult([data[index]]), answerKind: 'common', solutions: '2+' });
  expect(partial(1).partialAnswer).toBeUndefined();
  expect(Object.keys(partial(0).partialAnswer!.lines)).toHaveLength(1);
  expect(read({ ...bombResult(data), answerKind: 'example', solutions: '2+' }).partialAnswer).toBeUndefined();
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(view.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/timebomb\/2\/2\/g0g2$/);
});

it('keeps manual Time Bomb moves available for unnumbered bombs while rejecting a stationary one', () => {
  const { s, session, store, check } = board('timebomb');
  expect(s.addNumber(number('a|b','?'))).toBeTruthy();
  expect(s.addNumber(number('a','0'))).toBeTruthy();
  expect(() => url(session)).toThrow(UnsupportedSolverInput);
  expect(check().errors.map(e => e.failcode)).toContain('bombPaths');
  s.setActiveLayer('answer');
  expect(s.addLine(path('a|b', 'cell-0-0'))).toBeTruthy();
  expect(check().complete).toBe(true);
  const saved = store.getState().puzzle;
  const { session: loaded } = readPresetFile(JSON.parse(writePresetFile(session, 'play')));
  expect(loaded.store.getState().puzzle).toEqual(saved);
  expect(() => url(loaded)).toThrow(UnsupportedSolverInput);
  s.setActiveLayer('problem');
  expect(s.addNumber(number('a|b','1'))).toBeTruthy();
  expect(url(session)).toMatch(/timebomb\/2\/2\/1h0$/);
  expect(s.addNumber(number('A','1'))).toBeTruthy();
  expect(() => url(session)).toThrow(UnsupportedSolverInput);
  s.undo();
  expect(url(session)).toMatch(/timebomb\/2\/2\/1h0$/);
  s.redo();
  expect(() => url(session)).toThrow(UnsupportedSolverInput);
});

it('draws a stopped bomb next to a rock diagonally and skips an explicit dot', () => {
  const { s, store, check } = board('timebomb');
  s.addNumber(number('a|b','1'));
  s.addNumber(number('A','0'));
  const view = solverBoard(store.getState());
  const data = [tick(3, 1, '0'), mark(3, 3, 'dot')];
  const r = view.result(solverKitResult('timebomb',view.grid,view.problem,bombResult(data)));
  expect(Object.values(r.answer!.lines)).toEqual([expect.objectContaining(path('a|b','cell-0-0'))]);
  expect(check({ ...store.getState().puzzle, answer: r.answer! }).complete).toBe(true);
});
