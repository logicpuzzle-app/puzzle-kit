import { expect, it } from 'vitest';
import { board, open, rotateFixture, url } from './roomFixture';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { solverBoard } from '../rule-kit/solverBoard';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';

const pillar = (cellId: string, value: string) => ({
  cellId, value, position: 'center' as const, layer: 'problem' as const, size: 'large' as const, color: '#000000',
});
const passage = (cellId: string) => ({ cellId, layer: 'answer' as const, color: '#000000' });
const bed = (from: string, to: string) => ({
  from, to, lineTarget: 'cell' as const, fromType: 'cell' as const, toType: 'cell' as const,
  layer: 'answer' as const, color: '#008000', style: 'solid' as const, thickness: 'normal' as const,
});

it('keeps the ordered pillow end through changes of passage, pillar, and history', () => {
  const { s, store, check, session } = board('shugaku');
  expect(url(open('shugaku',true))).toMatch(/shugaku\/5\/5\/7005720081080061610$/);
  for (const value of ['5', '01', '@2', '-1']) expect(s.addNumber(pillar('a|b',value))).toBe('');
  expect(s.addNumber(pillar('cell-1-1','3'))).toBe('');
  const id = s.addNumber(pillar('a|b','1'));
  expect(url(session)).toMatch(/shugaku\/2\/2\/18$/);
  s.setActiveLayer('answer');
  expect(s.addSurface(passage('a|b'))).toBe('');
  expect(s.addLine(bed('a|b','A'))).toBe('');
  expect(s.addLine(bed('a','cell-1-1'))).toBe('');
  expect(s.addLine(bed('cell-0-0','A'))).toBe('');
  expect(s.addLine({ ...bed('A','a'),edgeId:'border / 1' })).toBe('');
  expect(s.addLine({ ...bed('A','a'),toType:'vertex' })).toBe('');
  s.addSurface(passage('cell-0-0'));
  s.addSurface(passage('A'));
  const line = s.addLine(bed('A','a'));
  expect(line).toBeTruthy();
  expect(s.addLine(bed('cell-0-0','a'))).toBe('');
  expect(check().complete).toBe(true);
  const correct = store.getState().puzzle;
  const answer = correct.answer;
  expect(Object.keys(answer.surfaces)).toHaveLength(1);
  expect(answer.lines[line]).toMatchObject({ from:'A',to:'a' });
  s.undo();
  expect(Object.keys(store.getState().puzzle.answer.surfaces)).toHaveLength(2);
  s.redo();
  expect(check().complete).toBe(true);
  const { session: loaded } = readPresetFile(JSON.parse(writePresetFile(session,'play')));
  expect(loaded.store.getState().puzzle.answer.lines[line]).toMatchObject({ from:'A',to:'a' });
  expect(loaded.store.getState().checkAnswer()?.complete).toBe(true);
  s.addSurface(passage('a'));
  expect(store.getState().puzzle.answer.lines[line]).toBeUndefined();
  s.undo();
  expect(store.getState().puzzle).toEqual(correct);
  s.setActiveLayer('problem');
  const view = solverBoard(store.getState());
  s.addNumber(pillar('A','?'));
  expect(view.matches(store.getState())).toBe(false);
  expect(store.getState().puzzle.answer.lines[line]).toBeUndefined();
  s.undo();
  expect(store.getState().puzzle).toEqual(correct);
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(view.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/shugaku\/2\/2\/81$/);
  expect(store.getState().puzzle.problem.numbers[id].cellId).toBe('a|b');
  const swapped = structuredClone(correct);
  Object.assign(swapped.answer.lines[line], { from:'a',to:'A' });
  expect(check(swapped).errors.map(e => e.failcode)).toContain('bedCount');
  for (const patch of [{ from:'cell-1-1' }, { fromType:'vertex' }, { edgeId:'border / 1' },
    { layer:'problem' }, { from:undefined }, { id:'a' }, { style:'double' }]) {
    const bad = structuredClone(correct);
    Object.assign(bad.answer.lines[line],patch);
    expect(check(bad).errors.map(e => e.failcode)).toContain('unavailable');
  }
});

const green = (x:number,y:number,item:string) => ({ x,y,item,color:'green' });
const marks = [green(3,1,'block'),green(1,3,'square'),green(3,3,'dot'),
  green(1,2,'boldWall'),green(3,2,'boldWall'),green(2,3,'cross')];
const report = (data = marks): KitResult => ({
  kind:'school_trip', engine:'cspuz', status:'ok', solutions:'1', answerKind:'full', elapsedMs:1,
  raw:{ board:{ width:2,height:2,data } },
});

it('accepts complete school_trip reports only, without inferring unreported pillows or pairs', () => {
  const { s, store, check } = board('shugaku');
  s.addNumber(pillar('a|b','1'));
  const view = solverBoard(store.getState());
  const read = (r: KitResult) => view.result(solverKitResult('shugaku',view.grid,view.problem,r));
  const answer = read(report([...marks].reverse())).answer!;
  expect(Object.values(answer.lines)).toMatchObject([{ from:'A',to:'a' }]);
  expect(Object.values(answer.surfaces)).toMatchObject([{ cellId:'cell-0-0' }]);
  expect(check({ ...store.getState().puzzle,answer }).complete).toBe(true);
  expect(() => read({ ...report(), kind:'shugaku' })).toThrow(InvalidSolverOutput);
  for (const bad of [...marks.map((_,i) => marks.filter((_,k) => i !== k)), [...marks, marks[0]],
    [...marks,green(1,1,'block')], [...marks,green(2,1,'cross')], [...marks,green(4,1,'boldWall')],
    marks.map(m => m.item === 'dot' ? { ...m, item:'square' } : m)]) {
    expect(() => read(report(bad))).toThrow(InvalidSolverOutput);
  }
  const partial = (data:typeof marks) => read({ ...report(data), answerKind:'common',solutions:'2+' }).partialAnswer;
  expect(() => partial([marks[0],green(1,2,'cross')])).toThrow(InvalidSolverOutput);
  expect(partial([marks[1],marks[2]])).toBeUndefined();
  expect(partial([marks[1],marks[5]])).toBeUndefined();
  expect(Object.keys(partial([marks[0],marks[5]])!.lines)).toHaveLength(0);
  expect(Object.values(partial([marks[1],marks[2],marks[5]])!.lines)).toMatchObject([{ from:'A',to:'a' }]);
});
