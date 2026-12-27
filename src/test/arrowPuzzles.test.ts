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

it('traces a return to the same firefly and keeps a directionless receiver separate', () => {
  const { s, session, store, check } = board('firefly');
  expect(url(open('firefly',true))).toMatch(/firefly\/5\/5\/j40b20f10b30a$/);
  for (const invalid of ['01','256','-1',' 2','']) expect(s.addNumber(clue('a|b', invalid,4))).toBe('');
  for (const stale of ['border / 6','cell-1-1','a|b ']) expect(s.addNumber(clue(stale,'3',4))).toBe('');
  const id = s.addNumber(clue('a|b','3',4));
  expect(id).toBeTruthy();
  expect(url(session)).toMatch(/firefly\/2\/2\/43c$/);
  const view = solverBoard(store.getState());
  s.setActiveLayer('answer');
  const cells = ['a|b','cell-0-0','a','A','a|b'];
  for (let i = 0; i < 4; i++) expect(s.addLine(path(cells[i], cells[i+1]))).toBeTruthy();
  expect(check().complete).toBe(true);
  const snapshot = store.getState().puzzle;
  const { session: loaded } = readPresetFile(JSON.parse(writePresetFile(session,'play')));
  expect(loaded.store.getState().puzzle).toEqual(snapshot);
  expect(loaded.store.getState().checkAnswer()?.complete).toBe(true);
  s.setActiveLayer('problem');
  writeCountArrow(store.getState(),'a|b','2');
  expect(view.matches(store.getState())).toBe(false);
  expect(check().errors.map(e => e.failcode)).toContain('beamTurns');
  s.undo();
  expect(store.getState().puzzle).toEqual(snapshot);
  s.redo();
  expect(store.getState().puzzle.problem.numbers[id]).toMatchObject({ direction: 4, value: '2' });
  s.undo();
  writeCountArrow(store.getState(),'a|b','?',0);
  expect(() => url(session)).toThrow(UnsupportedSolverInput);
  expect(check().errors.map(e => e.failcode)).toContain('beamSource');
  s.undo();
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/firefly\/2\/2\/c43$/);
  expect(store.getState().checkAnswer()?.complete).toBe(false);
  const bad = structuredClone(snapshot);
  bad.problem.numbers[id].cellId = 'cell-1-1';
  expect(check(bad).errors.some(e => e.failcode === 'unavailable')).toBe(true);
});

it('reports only supplied Firefly segments on a partial reply, even on a shared ID', () => {
  const { s, store, check } = board('firefly');
  s.addNumber(clue('a|b','3',4));
  const view = solverBoard(store.getState());
  const run = (r: KitResult) => solverKitResult('firefly',view.grid,view.problem,r);
  const reports = [[1,0],[2,1],[1,2],[0,1]].map(([x,y]) => mark(x,y,'boldWall'));
  const solved = view.result(run(sdk('firefly',reports)));
  expect(Object.values(solved.answer!.lines)).toContainEqual(expect.objectContaining(path('a|b','cell-0-0')));
  expect(check({ ...store.getState().puzzle, answer: solved.answer! }).complete).toBe(true);
  expect(() => run(sdk('slither',reports))).toThrow(InvalidSolverOutput);
  for (const item of [undefined,reports[1],mark(3,0,'boldWall'),mark(1,1,'boldWall'),mark(1,0,'line'),mark(1,0,'cross')]) {
    const wrong = item ? [item,...reports.slice(1)] : reports.slice(1);
    expect(() => run(sdk('firefly',wrong))).toThrow(InvalidSolverOutput);
  }
  const common = run({ ...sdk('firefly',[reports[0]]), answerKind: 'common', solutions: '2+' });
  expect(common.status).toBe('multiple');
  expect(Object.keys(common.partialAnswer!.lines)).toHaveLength(1);
});

it('permits an empty answer only when a printed digit satisfies the minimum in Hebi-Ichigo', () => {
  const { s, session, store, check } = board('hebiichigo');
  expect(s.addNumber(clue('a|b','6',4))).toBe('');
  const id = s.addNumber(clue('a|b','?',4));
  expect(() => url(session)).toThrow(UnsupportedSolverInput);
  expect(check().errors.map(e => e.failcode)).toContain('snakeNumber');
  writeCountArrow(store.getState(),'a|b','0');
  expect(url(session)).toMatch(/hebi\/2\/2\/40c$/);
  expect(check().complete).toBe(true);
  s.setActiveLayer('answer');
  const answer = (cell: string, n: string) => ({ ...number(cell,n), layer: 'answer' as const });
  expect(s.addNumber(answer('a|b','1'))).toBe('');
  for (const invalid of ['0','6','?']) expect(s.addNumber(answer('a',invalid))).toBe('');
  const digit = s.addNumber(answer('cell-0-0','1'));
  expect(digit).toBeTruthy();
  expect(check().errors.map(e => e.failcode)).toContain('snakeSight');
  s.setActiveLayer('problem');
  writeCountArrow(store.getState(),'a|b',undefined,0);
  expect(store.getState().puzzle.problem.numbers[id]).toMatchObject({ value: '0', direction: 0 });
  expect(check().errors.map(e => e.failcode)).toEqual(['snakeGroup']);
  const before = store.getState().puzzle;
  writeCountArrow(store.getState(),'cell-0-0','?',0);
  expect(store.getState().puzzle.answer.numbers).toEqual({});
  s.undo();
  expect(store.getState().puzzle).toEqual(before);
  s.redo();
  expect(check().complete).toBe(true);
  const { session: loaded } = readPresetFile(JSON.parse(writePresetFile(session,'edit')));
  expect(loaded.store.getState().puzzle).toEqual(store.getState().puzzle);
});

it('maps snake digits and explicit empty cells while rejecting stale or incomplete reports', () => {
  const session = open('hebiichigo',true);
  expect(url(session)).toMatch(/hebi\/5\/5\/0\.b0\.0\.0\.a0\.0\.24c0\.a150\.45b0\.0\.c$/);
  const view = solverBoard(session.store.getState());
  const reports = ['#21##','#3###','54.#.','###54','##123'].flatMap((row,r) =>
    [...row].flatMap((v,c) => v === '#' ? [] : [mark(2*c+1,2*r+1, v === '.' ? 'dot' : { kind:'text', data:v })]));
  const run = (r: KitResult) => solverKitResult('hebiichigo',view.grid,view.problem,r);
  const result = view.result(run(sdk('hebiichigo',reports,5)));
  expect(result.status).toBe('solved');
  expect(Object.keys(result.answer!.numbers)).toHaveLength(10);
  for (const item of [undefined, reports[1],mark(1,1,'dot'),mark(2,1,'dot'),mark(3,1,'dot'),
    mark(3,1,{kind:'text',data:'02'}),mark(3,1,{kind:'text',data:'6'}),mark(3,1,{kind:'text',data:'1'})]) {
    const wrong = item ? [item,...reports.slice(1)] : reports.slice(1);
    expect(() => run(sdk('hebiichigo',wrong,5))).toThrow(InvalidSolverOutput);
  }
  const common = run({ ...sdk('hebiichigo',[reports[0]],5), answerKind: 'common', solutions: '2+' });
  expect(Object.keys(common.partialAnswer!.numbers)).toHaveLength(1);
});
