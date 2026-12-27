import { expect, it } from 'vitest';
import { board, open, rotateFixture, url } from './roomFixture';
import { curveFrame, draftCurve, curveModels } from '../constraints/helpers/curves';
import { createEmptyElements } from '../store/slices/elements/state';
import { createPuzzleStore } from '../store/puzzleStore';
import { solverSlots } from '../solver/gridSlots';
import { solverKitUrl, UnsupportedSolverInput } from '../solver/sdkInput';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { solverBoard } from '../rule-kit/solverBoard';

const pid = 'curvedata';
const row = { h:1,w:2,edges:[0] };
const column = { h:2,w:1,edges:[0] };
const given = (cellId: string, value: string) => ({
  cellId,value,position:'center' as const,layer:'problem' as const,size:'large' as const,color:'#000',
});
const stroke = (from:string,to:string,wall=false) => {
  const kind = wall ? 'vertex' as const : 'cell' as const;
  return { from,to,lineTarget:wall ? 'edge' as const : 'cell' as const,fromType:kind,toType:kind,
    layer:wall ? 'problem' as const : 'answer' as const,color:'#008000',style:'solid' as const,thickness:'normal' as const };
};

it('trims a drawing only in the dialog and preserves the first direction and every turn', () => {
  const figure = {h:2,w:2,edges:[0,2]};
  const frame = curveFrame(figure,6)!;
  expect(frame.figure.edges.map(i => frame.sites[i])).toEqual([[2,2,3,2],[2,2,2,3]]);
  expect(draftCurve(frame.figure)).toMatchObject({ figure,code:'30',strokes:[[0,0,1,0],[0,0,0,1]] });
  expect(curveModels({ curves:[frame.figure] })).toBeNull();
  expect(draftCurve({ ...figure, edges:[0,1] })).toBeUndefined();
  const { s, session } = board(pid);
  expect(s.setCurveFigures([figure])).toBe(true);
  figure.edges.length = 0;
  expect(url(session)).toMatch(/\/j\/2\/2\/30$/);
  const file = JSON.parse(writePresetFile(session,'edit'));
  for (const bad of [null,false,{},[null],[frame.figure],[{h:1,w:1,edges:[0]}],
    [{...row,w:'2'}],[{...row,edges:[0,0]}],[{...row,other:true}],[{...row,edges:[1]}]]) {
    const next = structuredClone(file);
    next.board.state.problem.ruleParameters.curves = bad;
    expect(() => readPresetFile(next)).toThrow();
  }
});

it('reuses diagram numbers and closes gaps atomically without changing board or annotation IDs', () => {
  const { s, session, store, check } = board(pid);
  expect(url(open(pid,true))).toMatch(/curvedata\/5\/5\/4h3n2m=0g1g\/bgh887126\/3\/2\/700\/3\/3\/0285\/3\/2\/f40\/4\/1\/51\/2\/4\/2930$/);
  expect(s.addNumber(given('a|b','1'))).toBe('');
  expect(s.setCurveFigures([column,row])).toBe(true);
  for (const bad of ['0','3','01','unused','?1','-1']) expect(s.addNumber(given('a|b',bad))).toBe('');
  expect(s.addNumber(given('cell-1-1','1'))).toBe('');
  const id = s.addNumber(given('a|b','2'));
  const twin = s.addNumber(given('A','2'));
  expect(id && twin).toBeTruthy();
  expect(url(session)).toMatch(/\/1g1g\/1\/2\/2\/2\/1\/1$/);
  const before = store.getState().puzzle;
  const pending = solverBoard(store.getState());
  expect(s.removeCurveFigure(1)).toBe(false);
  expect(s.setCurveFigures([row])).toBe(false);
  expect(s.removeCurveFigure(0)).toBe(true);
  expect(pending.matches(store.getState())).toBe(false);
  const changed = store.getState().puzzle;
  expect(changed.problem.numbers[id]).toMatchObject({id,cellId:'a|b',value:'1'});
  expect(changed.problem.numbers[twin]).toMatchObject({id:twin,cellId:'A',value:'1'});
  expect(url(session)).toMatch(/\/0g0g\/2\/1\/1$/);
  s.undo();
  expect(store.getState().puzzle).toEqual(before);
  s.redo();
  expect(store.getState().puzzle).toEqual(changed);
  store.setState({ topology:rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/\/g0g0\/2\/1\/1$/);
  s.setActiveLayer('answer');
  expect(s.setCurveFigures([column])).toBe(false);
  expect(s.addLine(stroke('a|b','a'))).toBe('');
  expect(s.addLine(stroke('a|b','cell-0-0'))).toBeTruthy();
  expect(s.addLine(stroke('A','a'))).toBeTruthy();
  expect(check().complete,JSON.stringify(check())).toBe(true);
  const saved = JSON.parse(writePresetFile(session,'play'));
  const loaded = readPresetFile(saved).session;
  expect(loaded.store.getState().puzzle).toEqual(store.getState().puzzle);
  saved.board.state.problem.numbers[id].value = '2';
  expect(() => readPresetFile(saved)).toThrow();
});

it('retains a wall that does not divide a room and separates it from a center line', () => {
  const { s, session, store, check } = board(pid);
  expect(s.addNumber(given('a|b','?'))).toBeTruthy();
  expect(s.addNumber(given('A','#'))).toBeTruthy();
  expect(s.addNumber(given('a','#'))).toBeTruthy();
  expect(url(session)).toMatch(/\/\.g==\/$/);
  const wall = stroke('c','a',true);
  expect(s.addLine({...wall,fromType:'cell'})).toBe('');
  expect(s.addLine({...wall,edgeId:'border / 2'})).toBe('');
  const key = s.addLine(wall);
  expect(key).toBeTruthy();
  expect(url(session)).toMatch(/\/\.g==\/bg0$/);
  s.setActiveLayer('answer');
  const line = stroke('a|b','cell-0-0');
  expect(s.addLine({...line,edgeId:'border / 2'})).toBe('');
  const id = s.addLine(line);
  expect(id).toBeTruthy();
  expect(check().errors.map(e => e.failcode)).toContain('curveWall');
  s.setActiveLayer('problem');
  s.removeLine(key);
  expect(check().complete,JSON.stringify(check())).toBe(true);
  s.undo();
  expect(store.getState().puzzle.problem.lines[key]).toBeDefined();
  expect(store.getState().puzzle.answer.lines[id]).toBeDefined();
  expect(check().complete).toBe(false);
});

const grid = { ...createPuzzleStore().useStore.getState().grid, gridType:'square' as const,rows:2,cols:2,
  marginTop:2,marginLeft:1 };
const slots = solverSlots(grid);
const green = (x:number,y:number,item:string) => ({x,y,item,color:'green'});
const data = [green(2,1,'line'),green(2,3,'line'),green(1,2,'cross'),green(3,2,'cross')];
const reply = (items=data): KitResult => ({
  kind:pid,status:'ok',engine:'cspuz',answerKind:'full',solutions:'1',elapsedMs:1,
  raw:{board:{width:2,height:2,data:items}},
});

it('reads one disposition for every side and checks the full drawing against the referenced diagrams', () => {
  const problem = createEmptyElements();
  for (const [id,i] of [['A',0],['B',1]] as const)
    problem.numbers[id] = {id,...given(slots.cell(i,0),'1')};
  problem.ruleParameters = { curves:[row] };
  const query = () => solverKitUrl(pid,grid,problem);
  expect(query()).toMatch(/\/0g0g\/2\/1\/1$/);
  const read = (r: KitResult) => solverKitResult(pid,grid,problem,r);
  expect(Object.values(read(reply()).answer!.lines)).toHaveLength(2);
  for (const bad of [reply(data.slice(0,3)),reply([...data,data[0]]),reply([green(0,1,'cross'),...data.slice(1)]),
    reply([green(1,1,'line'),...data.slice(1)]),reply([green(2,1,'wall'),...data.slice(1)]),
    reply([green(2,1,'cross'),...data.slice(1)]),{...reply(),kind:'mashu'}])
    expect(() => read(bad)).toThrow(InvalidSolverOutput);
  const part = read({ ...reply(data.slice(0,1)),answerKind:'common',solutions:'2+' });
  expect(part.answer).toBeUndefined();
  expect(Object.values(part.partialAnswer!.lines)).toHaveLength(1);
  problem.ruleParameters.curves = [column];
  expect(() => read(reply())).toThrow(InvalidSolverOutput);
  problem.ruleParameters.curves = [];
  expect(query).toThrow(UnsupportedSolverInput);
  problem.numbers.A.value = '?';
  problem.numbers.B.value = '?';
  expect(query()).toMatch(/\/\.g\.g\/$/);
  problem.ruleParameters.shapeBank = ['#'];
  expect(query).toThrow(UnsupportedSolverInput);
});
