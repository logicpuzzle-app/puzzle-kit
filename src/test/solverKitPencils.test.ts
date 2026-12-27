import { expect, it } from 'vitest';
import { board, open, rotateFixture, url } from './roomFixture';
import { createPuzzleStore } from '../store/puzzleStore';
import { createEmptyElements } from '../store/slices/elements/state';
import { solverSlots } from '../solver/gridSlots';
import { solverKitUrl, UnsupportedSolverInput } from '../solver/sdkInput';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { runDataDrivenValidation } from '../constraints/validators';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { pencilTips } from '../constraints/helpers/pencilMarks';

const pid = 'pencils';
const given = (cellId: string, value: string) => ({
  cellId, value, position: 'center' as const, layer: 'problem' as const, size: 'large' as const, color: '#000',
});
const tip = (cellId: string, dir: number, layer: 'problem' | 'answer' = 'problem') => ({
  cellId, layer, symbolType: pencilTips[dir].symbol, pointType: 'cell' as const,
  rotation: 0, color: '#000', size: 'large' as const,
});
const stroke = (from: string, to: string, wall = false) => {
  const kind = wall ? 'vertex' as const : 'cell' as const;
  return { from, to, lineTarget: wall ? 'edge' as const : 'cell' as const, fromType: kind, toType: kind,
    layer: 'answer' as const, color: '#008000', style: 'solid' as const, thickness: 'normal' as const };
};

it('encodes the side of the wood and preserves a tip when turned, replaced and restored', () => {
  const { store, s, session } = board(pid);
  expect(url(open(pid,true))).toMatch(/pencils\/5\/5\/22jni2222jn2jli22k$/);
  expect(s.addSymbol(tip('cell-1-1',0))).toBe('');
  expect(s.addSymbol({ ...tip('a|b',0),pointType:'vertex' })).toBe('');
  expect(s.addSymbol({ ...tip('a|b',0),rotation:90 })).toBe('');
  const first = s.addSymbol(tip('a|b',0));
  expect(first).toBeTruthy();
  expect(url(session)).toMatch(/\/gm$/);
  expect(s.addSymbol(tip('a|b',2))).toBe(first);
  expect(url(session)).toMatch(/\/im$/);
  store.setState({ topology:rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/\/mi$/);
  store.setState({ topology:s.topology });
  for (const n of ['+1','01','4096']) expect(s.addNumber(given('a|b',n))).toBe('');
  expect(s.addNumber(given('a|b','?'))).toBeTruthy();
  expect(url(session)).toMatch(/\/\.m$/);
  s.undo();
  expect(store.getState().puzzle.problem.symbols[first].symbolType).toBe('triangle-left-filled');
  s.redo();
  expect(s.addNumber(given('a|b','0'))).toBeTruthy();
  expect(() => url(session)).toThrow(UnsupportedSolverInput);
  expect(() => url(session)).toThrow(/printed zero/);
  s.setActiveLayer('answer');
  expect(s.addSymbol(tip('a|b',0,'answer'))).toBe('');
  const id = s.addSymbol(tip('a',0,'answer'));
  expect(s.addSymbol(tip('a',1,'answer'))).toBe(id);
  expect(s.addNumber({ ...given('A','2'), layer:'answer' })).toBe('');
  s.setActiveLayer('problem');
  expect(s.addNumber(given('a','2'))).toBeTruthy();
  expect(Object.keys(store.getState().puzzle.answer.symbols)).toHaveLength(0);
  s.undo();
  expect(store.getState().puzzle.answer.symbols[id].symbolType).toBe('triangle-down-filled');
});

it('distinguishes vertex borders from strokes on the same side and restores their original references', () => {
  const { store, s, check, session } = board(pid);
  s.setActiveLayer('answer');
  expect(s.addLine(stroke('a|b','a'))).toBe('');
  expect(s.addLine({ ...stroke('a|b','cell-0-0'),edgeId:'border / 2' })).toBe('');
  expect(s.addLine({ ...stroke('c','a',true),fromType:'cell' })).toBe('');
  expect(s.addLine(stroke('c','vertex-99-99',true))).toBe('');
  const line = s.addLine(stroke('a|b','cell-0-0'));
  expect(line).toBeTruthy();
  expect(s.addLine(stroke('cell-0-0','a|b'))).toBe(line);
  const wall = s.addLine(stroke('c','a',true));
  expect(wall).toBeTruthy();
  expect(Object.keys(store.getState().puzzle.answer.lines)).toEqual([wall]);
  expect(store.getState().puzzle.answer.lines[wall].edgeId).toBe('border / 1');
  s.undo();
  expect(Object.keys(store.getState().puzzle.answer.lines)).toEqual([line]);
  s.redo();
  const correct = store.getState().puzzle;
  const loaded = readPresetFile(JSON.parse(writePresetFile(session,'play'))).session;
  expect(loaded.store.getState().puzzle.answer).toEqual(correct.answer);
  for (const patch of [{ id:'other' },{ from:'cell-1-1' },{ toType:'cell' },{ edgeId:'border / 7' },
    { layer:'problem' },{ style:'double' },{ directed:true }]) {
    const bad = structuredClone(correct);
    Object.assign(bad.answer.lines[wall],patch);
    expect(check(bad).errors.map(e => e.failcode)).toContain('unavailable');
  }
});

const grid = { ...createPuzzleStore().useStore.getState().grid, gridType:'square' as const,
  rows:2, cols:3, marginTop:1, marginLeft:2 };
const slots = solverSlots(grid);
const green = (x:number,y:number,item:string) => ({ x,y,item,color:'green' });
const marks = [green(1,2,'boldWall'),green(2,1,'cross'),green(3,2,'cross'),green(4,1,'line'),
  green(5,2,'cross'),green(2,3,'cross'),green(4,3,'line'),green(3,3,'pencilLeft')];
const reply = (data=marks): KitResult => ({
  kind:pid, status:'ok',engine:'cspuz',answerKind:'full',solutions:'1',elapsedMs:1,
  raw:{ board:{ height:2,width:3,data } },
});
function example() {
  const problem = createEmptyElements();
  problem.numbers['a|b'] = { ...given(slots.cell(0,0),'1'),id:'a|b' };
  problem.symbols['a'] = { ...tip(slots.cell(0,1),3),id:'a' };
  const read = (r:KitResult) => solverKitResult(pid,grid,problem,r);
  return {problem,read};
}

it('checks both given and reported tips, the shared outline and the 0 and ? body rules', () => {
  const { problem,read } = example();
  const answer = read(reply([...marks].reverse())).answer!;
  const check = () => runDataDrivenValidation({problem,answer},grid,constraintCatalog.getSchema(pid)!,{},null,'grid');
  expect(check().complete).toBe(true);
  expect(Object.values(answer.symbols)).toMatchObject([{ cellId:slots.cell(1,1),symbolType:'triangle-right-filled' }]);
  const wall = Object.values(answer.lines).find(l => l.lineTarget === 'edge')!;
  expect(wall).toMatchObject({ edgeId:slots.edge('h',1,0), from:slots.vertex(1,0), to:slots.vertex(1,1) });
  problem.numbers['a|b'].value = '?';
  problem.numbers['b'] = { ...given(slots.cell(0,2),'0'),id:'b' };
  expect(check().complete).toBe(true);
  problem.numbers['b'].value = '?';
  expect(check().complete).toBe(false);
  delete problem.numbers['b'];
  delete answer.lines[wall.id];
  expect(check().complete).toBe(false);
});

it('rejects incomplete or conflicting SDK sides and only draws confirmed partial marks', () => {
  const { problem,read } = example();
  expect(() => read({ ...reply(),kind:'slither' })).toThrow(InvalidSolverOutput);
  for (const bad of [...marks.map((_,i)=>marks.filter((_,k)=>i!==k)), [...marks,marks[0]],
    [...marks,green(3,1,'pencilLeft')], [...marks,green(1,1,'pencilLeft')], [...marks,green(3,3,'pencilLeft')],
    [...marks,green(6,1,'line')], [...marks,green(2,2,'cross')], [green(1,2,'wall'),...marks.slice(1)]]) {
    expect(() => read(reply(bad))).toThrow(InvalidSolverOutput);
  }
  const partial = (data:typeof marks) => read({ ...reply(data),answerKind:'common',solutions:'2+' }).partialAnswer;
  expect(partial([marks[1]])).toBeUndefined();
  expect(Object.values(partial([marks[7]])!.symbols)).toHaveLength(1);
  expect(Object.values(partial([marks[3]])!.lines)).toHaveLength(1);
  expect(() => partial([green(1,1,'pencilDown')])).toThrow(InvalidSolverOutput);
  problem.symbols['b'] = { ...tip(slots.cell(0,0),0),id:'b' };
  expect(() => solverKitUrl(pid,grid,problem)).toThrow(UnsupportedSolverInput);
});
