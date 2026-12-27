import { expect, it } from 'vitest';
import { board, open, rotateFixture, url } from './roomFixture';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { solverBoard } from '../rule-kit/solverBoard';
import { UnsupportedSolverInput } from '../solver/sdkInput';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';
import { eraseFloor, toggleStop } from '../constraints/helpers/floorMarks';
import { inDomain, nextDigit, type NumberDomain } from '../constraints/helpers/numberSpec';

const number = (cellId: string, value: string) => ({
  cellId, value, position: 'center' as const, size: 'large' as const, color: '#000000',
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

it('keeps floor numbers on endpoints across entry, erasure and a changed upper limit', () => {
  const domain: NumberDomain = { min: 1, max: 4094, marks: ['start','finish'], clueFrame: 'floor' };
  expect(nextDigit(domain,'start','0')).toBeUndefined();
  expect(nextDigit(domain,'start/409','4')).toBe('start/4094');
  expect(nextDigit(domain,'start/409','5')).toBe('start/5');
  expect(eraseFloor('finish/40')).toBe('finish/4');
  expect(eraseFloor('finish/4')).toBe('finish');
  expect(eraseFloor('finish')).toBe('');
  expect(eraseFloor('lift-up')).toBe('');
  expect(toggleStop('23','start')).toBe('start/23');
  expect(toggleStop('finish/2','start')).toBe('start/2');
  expect(toggleStop('finish/2','finish')).toBe('2');
  for (const text of ['start/0','finish/4095','finish//1','start/','finish/01','S','lift/1','goal'])
    expect(inDomain(domain,text)).toBe(false);
  const { s, store, session, check } = board('bdwalk');
  expect(url(open('bdwalk',true))).toMatch(/bdwalk\/m\/4\/4\/41444444\.6\.356335033$/);
  const put = (cellId: string, value: string) => s.addNumber({ ...number(cellId,value),layer:'problem' });
  for (const value of ['?', '0', 'hole', '4095', 'start/4095']) expect(put('a',value)).toBe('');
  for (const id of ['cell-1-1','a|b ', 'border / 6']) expect(put(id,'start')).toBe('');
  const start = put('a|b','start/3');
  expect(() => url(session)).toThrow(UnsupportedSolverInput);
  expect(check().errors.map(e => e.failcode)).toContain('floorEnds');
  put('cell-0-0','lift-down');
  put('a','finish/1');
  expect(url(session)).toMatch(/bdwalk\/m\/2\/2\/112241g2$/);
  const view = solverBoard(store.getState());
  expect(s.setUnlimitedFloors(true)).toBe(true);
  expect(view.matches(store.getState())).toBe(false);
  expect(() => url(session)).toThrow(/floor limit/);
  s.undo();
  expect(url(session)).toMatch(/112241g2$/);
  s.redo();
  const restored = readPresetFile(JSON.parse(writePresetFile(session,'edit'))).session.store.getState().puzzle.problem;
  expect(restored.ruleParameters).toEqual({ unlimitedFloors: true });
  expect(restored.numbers[start].cellId).toBe('a|b');
  const bad = structuredClone(store.getState().puzzle);
  Object.assign(bad.problem.ruleParameters!, { unlimitedFloors: 1 });
  expect(check(bad).errors.some(e => e.failcode === 'unavailable')).toBe(true);
  s.undo();
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/22112g14$/);
  s.setActiveLayer('answer');
  expect(s.setUnlimitedFloors(true)).toBe(false);
});

it('encodes holes and water separately and never drops an unnumbered ball', () => {
  const { s, session, store, check } = board('herugolf');
  expect(url(open('herugolf',true))).toMatch(/herugolf\/5\/5\/06140jh4jhj2i2k2lhi4hh$/);
  const put = (cellId: string, value: string) => s.addNumber({ ...number(cellId,value),layer:'problem' });
  expect(s.setUnlimitedFloors(true)).toBe(false);
  for (const value of ['0','-1','01','4096','H','lift']) expect(put('a|b',value)).toBe('');
  expect(put('cell-1-1','1')).toBe('');
  const ball = put('a|b','1');
  put('A','water');
  put('cell-0-0','hole');
  expect(url(session)).toMatch(/herugolf\/2\/2\/41hj$/);
  const view = solverBoard(store.getState());
  s.updateNumber(ball,'?');
  expect(view.matches(store.getState())).toBe(false);
  expect(() => url(session)).toThrow(/every ball/);
  const bad = structuredClone(store.getState().puzzle);
  bad.problem.numbers.duplicate = { ...bad.problem.numbers[ball], id: 'duplicate', value:'water' };
  expect(check(bad).errors.some(e => e.failcode === 'unavailable')).toBe(true);
  delete bad.problem.numbers.duplicate;
  bad.problem.numbers[ball].cellId = 'cell-1-1';
  expect(check(bad).errors.some(e => e.failcode === 'unavailable')).toBe(true);
  s.undo();
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/herugolf\/2\/2\/8jh1$/);
});

for (const pid of ['bdwalk','herugolf']) it('restores only complete ' + pid + ' routes to the current cells', () => {
  const { s, store, session, check } = board(pid);
  const building = pid === 'bdwalk';
  const start = s.addNumber({ ...number('a|b',building ? 'start/1' : '1'), layer:'problem' });
  s.addNumber({ ...number('cell-0-0',building ? 'finish/1' : 'hole'), layer:'problem' });
  const view = solverBoard(store.getState());
  const reports = [mark(2,1,'line'),mark(3,2,'cross'),mark(2,3,'cross'),mark(1,2,'cross')];
  const read = (r: KitResult) => solverKitResult(pid,view.grid,view.problem,r);
  const solved = view.result(read(sdk(pid,reports)));
  expect(Object.values(solved.answer!.lines)).toContainEqual(expect.objectContaining(path('a|b','cell-0-0')));
  const puzzle = { ...store.getState().puzzle, answer: solved.answer! };
  expect(check(puzzle).complete).toBe(true);
  expect(() => read(sdk(pid,reports.slice(0,-1)))).toThrow(InvalidSolverOutput);
  expect(() => read(sdk('loop_special',reports))).toThrow(InvalidSolverOutput);
  expect(() => read(sdk(pid,[...reports, reports[0]]))).toThrow(InvalidSolverOutput);
  store.setState({ puzzle });
  const value = building ? 'start' : '?';
  s.updateNumber(start,value);
  expect(check().complete).toBe(true);
  const { session: loaded } = readPresetFile(JSON.parse(writePresetFile(session,'play')));
  expect(loaded.store.getState().puzzle.problem.numbers[start].value).toBe(value);
  expect(loaded.store.getState().checkAnswer()?.complete).toBe(true);
});
