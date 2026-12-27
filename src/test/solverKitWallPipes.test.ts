import { expect, it } from 'vitest';
import { board, open, rotateFixture, url } from './roomFixture';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { solverBoard } from '../rule-kit/solverBoard';
import { UnsupportedSolverInput } from '../solver/sdkInput';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';
import { writeCountArrow } from '../hooks/countArrowInput';

const number = (cellId: string, value: string) => ({
  cellId, value, position: 'center' as const, size: 'large' as const, color: '#000000',
});
const clue = (cellId: string, value: string, direction: 0 | 1 | 2 | 3 | 4) => ({
  ...number(cellId, value), direction, layer: 'problem' as const,
});
const path = (from: string, to: string) => ({
  from, to, lineTarget: 'cell' as const, fromType: 'cell' as const, toType: 'cell' as const,
  layer: 'answer' as const, color: '#008000', style: 'solid' as const, thickness: 'normal' as const,
});
const mark = (x: number, y: number, item: string | { kind: string; data: string }) => ({ x, y, item, color: 'green' });
const sdk = (kind: string, data: ReturnType<typeof mark>[], size = 2): KitResult => ({
  kind, status: 'ok', solutions: '1', answerKind: 'full', engine: 'cspuz', elapsedMs: 1,
  raw: { board: { width: size, height: size, data } },
});

it('uses the current castle wall location and keeps color, direction and count separate', () => {
  const { s, store, session, check } = board('castle');
  expect(url(open('castle',true))).toMatch(/castle\/5\/5\/a242c20\.010c00\.210a10\.a20\.e20\.20\.210a$/);
  expect(() => url(session)).toThrow(UnsupportedSolverInput);
  for (const key of ['a|b ', 'cell-1-1', 'border / 6']) expect(s.addNumber(clue(key, '1', 3))).toBe('');
  for (const v of ['01','256','-1','']) expect(s.addNumber(clue('a|b', v, 1))).toBe('');
  const id = s.addNumber({ ...clue('a|b','0',4), clueShade: 'black' });
  expect(id).toBeTruthy();
  expect(() => url(session)).toThrow(/white wall/);
  writeCountArrow(store.getState(),'a|b',undefined,undefined,'white');
  expect(url(session)).toMatch(/castle\/2\/2\/140c$/);
  const view = solverBoard(store.getState());
  writeCountArrow(store.getState(),'a|b','16',3);
  expect(view.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/castle\/2\/2\/1810c$/);
  writeCountArrow(store.getState(),'a|b',undefined,undefined,'gray');
  expect(store.getState().puzzle.problem.numbers[id].clueShade).toBeUndefined();
  expect(url(session)).toMatch(/castle\/2\/2\/0810c$/);
  s.undo();
  expect(store.getState().puzzle.problem.numbers[id].clueShade).toBe('white');
  s.redo();
  writeCountArrow(store.getState(),'a|b',undefined,0);
  expect(() => url(session)).toThrow(UnsupportedSolverInput);
  expect(check().errors.map(e => e.failcode)).toContain('castleArrow');
  writeCountArrow(store.getState(),'a|b','?',2,'white');
  expect(url(session)).toMatch(/castle\/2\/2\/12\.c$/);
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/castle\/2\/2\/c12\.$/);
  const bad = structuredClone(store.getState().puzzle);
  bad.problem.numbers[id].cellId = 'cell-1-1';
  expect(check(bad).errors.some(e => e.failcode === 'unavailable')).toBe(true);
});

it('rejects unexpected marks on castle walls and incomplete SDK edge lists', () => {
  const session = open('castle', true);
  const view = solverBoard(session.store.getState());
  const read = (data: ReturnType<typeof mark>[]) => solverKitResult('castle',view.grid,view.problem,
    { ...sdk('castle_wall',data,5),answerKind:'common',solutions:'2+' });
  expect(() => read([mark(2,1,'cross')])).toThrow(InvalidSolverOutput);
  expect(() => read([mark(4,1,'line')])).toThrow(InvalidSolverOutput);
  expect(() => read([mark(1,1,'line')])).toThrow(InvalidSolverOutput);
  expect(() => read([mark(6,1,'line'),mark(6,1,'cross')])).toThrow(InvalidSolverOutput);
  const drawn = read([mark(6,1,'line')]);
  expect(Object.keys(drawn.partialAnswer!.lines)).toHaveLength(1);
  expect(() => solverKitResult('castle',view.grid,view.problem,sdk('castle_wall',[mark(6,1,'line')],5)))
    .toThrow(InvalidSolverOutput);
});

it('uses a collision-free local SDK alias for zero and keeps the printed pipe on its cell', () => {
  const { s, session, store, check } = board('loopsp');
  expect(url(open('loopsp',true))).toMatch(/loopsp\/5\/5\/moin1jokn1ho1okoiok$/);
  const put = (cellId: string, value: string) => s.addNumber({ ...number(cellId,value),layer:'problem' });
  for (const value of ['-1','01','4096','pipe','pipe-up']) expect(put('a|b',value)).toBe('');
  expect(put('cell-1-1','0')).toBe('');
  const zero = put('a|b','0');
  expect(zero).toBeTruthy();
  expect(put('cell-0-0','1')).toBeTruthy();
  const second = put('a','0');
  expect(url(session)).toMatch(/loopsp\/2\/2\/21n2$/);
  s.updateNumber(second,'pipe-lu');
  expect(url(session)).toMatch(/loopsp\/2\/2\/21nk$/);
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/loopsp\/2\/2\/kn12$/);
  expect(store.getState().puzzle.problem.numbers[zero].value).toBe('0');
  const bad = structuredClone(store.getState().puzzle);
  bad.problem.numbers.duplicate = { ...bad.problem.numbers[zero], id: 'duplicate' };
  expect(check(bad).errors.some(e => e.failcode === 'unavailable')).toBe(true);
});

it('requires an explicit report even for a fixed pipe, and restores only confirmed edges', () => {
  const { s, store, session, check } = board('loopsp');
  const zero = s.addNumber({ ...number('a|b','0'),layer:'problem' });
  s.addNumber({ ...number('a','pipe-lu'),layer:'problem' });
  expect(url(session)).toMatch(/loopsp\/2\/2\/1ok$/);
  const view = solverBoard(store.getState());
  const reports = [[2,1],[3,2],[2,3],[1,2]].map(([x,y]) => mark(x,y,'line'));
  const read = (r: KitResult) => solverKitResult('loopsp',view.grid,view.problem,r);
  const solved = view.result(read(sdk('loop_special',reports)));
  expect(Object.values(solved.answer!.lines)).toContainEqual(expect.objectContaining(path('a|b','cell-0-0')));
  const puzzle = { ...store.getState().puzzle, answer: solved.answer! };
  expect(check(puzzle).complete).toBe(true);
  expect(() => read(sdk('loop_special',reports.slice(1)))).toThrow(InvalidSolverOutput);
  expect(() => read(sdk('castle_wall',reports))).toThrow(InvalidSolverOutput);
  const printed = { ...reports[1], color:'black' };
  const partial = read({ ...sdk('loop_special',[printed,reports[0]]), answerKind:'common', solutions:'2+' });
  expect(Object.keys(partial.partialAnswer!.lines)).toHaveLength(1);
  store.setState({ puzzle });
  const { session: loaded } = readPresetFile(JSON.parse(writePresetFile(session,'play')));
  expect(loaded.store.getState().puzzle.problem.numbers[zero].value).toBe('0');
  expect(loaded.store.getState().checkAnswer()?.complete).toBe(true);
});
