import { expect, it } from 'vitest';
import { board, open, rotateFixture, url } from './roomFixture';
import { createPuzzleStore } from '../store/puzzleStore';
import { createEmptyElements } from '../store/slices/elements/state';
import { solverSlots } from '../solver/gridSlots';
import { solverKitUrl, UnsupportedSolverInput } from '../solver/sdkInput';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';
import { runDataDrivenValidation } from '../constraints/validators';
import { constraintCatalog } from '../constraints/ConstraintCatalog';

const pid = 'slalom';
const given = (cellId: string, value: string) => ({
  cellId, value, position: 'center' as const, layer: 'problem' as const, size: 'large' as const, color: '#000',
});

it('projects the starting point from current cell geometry, with opaque IDs and a live frame', () => {
  const { s, session, store, check } = board(pid);
  expect(url(open(pid,true))).toMatch(/slalom\/d\/6\/6\/[^/]+\/7$/);
  for (const n of ['1','start/1','wall/2','horizontal/0','vertical/01','vertical/4096','vertical/1/1'])
    expect(s.addNumber(given('a|b',n))).toBe('');
  expect(s.addNumber(given('cell-1-1','start'))).toBe('');
  expect(s.addNumber(given('a|b','start'))).toBeTruthy();
  const q = url(session);
  expect(q).toMatch(/slalom\/d\/4\/4\/[^/]+\/5$/);
  store.setState({ topology:rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/\/10$/);
  s.setActiveLayer('answer');
  for (const [from,to] of [['a|b','cell-0-0'],['cell-0-0','a'],['a','A'],['A','a|b']]) {
    const line = { from, to, lineTarget:'cell' as const, fromType:'cell' as const, toType:'cell' as const,
      layer:'answer' as const, style:'solid' as const, color:'#008000', thickness:'normal' as const };
    expect(s.addLine({ ...line, fromType:'vertex' })).toBe('');
    expect(s.addLine(line)).toBeTruthy();
  }
  expect(check().errors).toEqual([]);
  s.undo();
  expect(check().errors.length).toBeGreaterThan(0);
  s.redo();
  expect(check().errors).toEqual([]);
  const bad = structuredClone(store.getState().puzzle);
  Object.values(bad.problem.numbers)[0].cellId = 'cell-9-9';
  expect(check(bad).errors.length).toBeGreaterThan(0);
});

const grid = { ...createPuzzleStore().useStore.getState().grid, gridType:'square' as const,
  rows:3, cols:3, marginTop:1, marginLeft:2 };
const slots = solverSlots(grid);
const marks = [[4,3],[6,3],[7,4],[7,6],[6,7],[4,7],[3,6],[3,4]].map(([x,y]) => ({x,y,item:'line',color:'green'}));
const reply = (data=marks): KitResult => ({
  kind:pid, status:'ok',engine:'cspuz',answerKind:'full',solutions:'1',elapsedMs:1,
  raw:{ board:{ height:5,width:5,data } },
});
function example() {
  const problem = createEmptyElements();
  for (const [i,v] of ['start','vertical/1','','horizontal/4','wall','horizontal','','vertical/3',''].entries()) {
    const id = 'clue+' + i;
    if (v) problem.numbers[id] = { ...given(slots.cell(Math.floor(i/3),i%3),v),id };
  }
  const read = (r: KitResult) => solverKitResult(pid,grid,problem,r);
  return {problem,read};
}

it('checks green sides in the original rectangle and rejects a false crossing order', () => {
  const {problem, read} = example();
  const answer = read(reply([...marks].reverse())).answer!;
  expect(Object.keys(answer.lines)).toHaveLength(8);
  for (const [x,y] of [[1,2],[4,1],[8,5],[5,4],[3,3],[4,3],[3.5,6]]) {
    expect(() => read(reply([...marks,{x,y,color:'green',item:'cross'}]))).toThrow(InvalidSolverOutput);
  }
  expect(() => read(reply(marks.slice(1)))).toThrow(InvalidSolverOutput);
  expect(() => read({ ...reply(), kind:'castle_wall' })).toThrow(InvalidSolverOutput);
  problem.numbers['clue+3'].value = 'horizontal/2';
  const result = runDataDrivenValidation({problem,answer}, grid, constraintCatalog.getSchema(pid)!, {},null,'grid');
  expect(result.errors.length).toBeGreaterThan(0);
  expect(() => read(reply())).toThrow(InvalidSolverOutput);
});

it('keeps an interior gate with no black post playable without sending a relaxed problem', () => {
  const {problem} = example();
  // Neither end of this interior gate has a post.
  const larger = { ...grid, rows: 4 };
  const p = createEmptyElements();
  const frame = solverSlots(larger);
  p.numbers.s = { ...given(frame.cell(0,0),'start'), id:'s' };
  p.numbers.g = { ...given(frame.cell(1,1),'vertical/1'), id:'g' };
  expect(() => solverKitUrl(pid,larger,p)).toThrow(UnsupportedSolverInput);
  expect(() => solverKitUrl(pid,larger,p)).toThrow(/separate black posts/);
  const answer = createEmptyElements();
  const loop = [frame.cell(1,0), frame.cell(1,1), frame.cell(1,2), frame.cell(2,2), frame.cell(2,1), frame.cell(2,0)];
  p.numbers.s.cellId = loop[0];
  loop.forEach((from,i) => {
    const id = 'step-' + i;
    answer.lines[id] = { id, from, to:loop[(i+1)%loop.length], lineTarget:'cell', fromType:'cell', toType:'cell',
      layer:'answer', style:'solid', color:'#008000', thickness:'normal' };
  });
  const check = () => runDataDrivenValidation({problem:p,answer}, larger, constraintCatalog.getSchema(pid)!, {},null,'grid');
  expect(check().errors).toEqual([]);
  p.numbers.g.value = 'vertical/2';
  expect(check().errors.length).toBeGreaterThan(0);
  p.numbers.g.value = 'vertical';
  expect(solverKitUrl(pid,larger,p)).toContain('slalom/d/5/6/');
  expect(() => solverKitUrl(pid,grid,{...problem,numbers:{}})).toThrow(UnsupportedSolverInput);
});
