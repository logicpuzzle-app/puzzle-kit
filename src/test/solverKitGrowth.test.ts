import { expect, it } from 'vitest';
import { board, open, rotateFixture, url } from './roomFixture';
import { growthArrow, growthMark } from '../constraints/helpers/growth';
import { createEmptyElements } from '../store/slices/elements/state';
import { createPuzzleStore } from '../store/puzzleStore';
import { solverSlots } from '../solver/gridSlots';
import { solverKitUrl, UnsupportedSolverInput } from '../solver/sdkInput';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';
import { runDataDrivenValidation } from '../constraints/validators';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { solverBoard } from '../rule-kit/solverBoard';

const pid = 'evolmino';
const mark = (cellId: string, symbolType: string) => ({
  cellId, symbolType, pointType: 'cell' as const, rotation: 0, color: '#000000', layer: 'problem' as const, size: 'large' as const,
});

it('serializes the current direction of each arrow and rejects ambiguous geometry', () => {
  expect(url(open(pid, true))).toMatch(/evolmino\/5\/5\/94cd0ga092e04ga0s$/);
  const { s, store, session, check } = board(pid);
  expect(s.addLine(growthArrow('a|b','a'))).toBe('');
  expect(s.addLine(growthArrow('a','cell-0-1'))).toBe('');
  expect(s.addLine({ ...growthArrow('a|b','cell-0-0'), edgeId: 'border / 2' })).toBe('');
  expect(s.addLine({ ...growthArrow('a|b','cell-0-0'), toType: 'vertex' })).toBe('');
  const id = s.addLine({ ...growthArrow('a|b','cell-0-0'), edgeId: 'border / 1' });
  const bend = s.addLine(growthArrow('cell-0-0','a'));
  expect(id).toBeTruthy();
  expect(bend).toBeTruthy();
  expect(url(session)).toMatch(/evolmino\/2\/2\/00402$/);
  for (const [a,b] of [['a|b','A'],['A','a'],['a|b','cell-0-0'],['a','cell-0-0']]) {
    expect(s.addLine(growthArrow(a,b))).toBe('');
  }
  expect(s.addLine(growthArrow('a','A'))).toBeTruthy();
  expect(s.addLine(growthArrow('A','a|b'))).toBe('');
  s.undo();
  expect(check().errors.map(e => e.failcode)).toContain('growthCount');
  const pending = solverBoard(store.getState());
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(pending.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/\/001014$/);
  const loaded = readPresetFile(JSON.parse(writePresetFile(session,'edit'))).session;
  expect(url(loaded)).toEqual(url(session));
  expect(loaded.store.getState().puzzle).toEqual(store.getState().puzzle);
  for (const patch of [{ id: 'stale' }, { from: 'a|b ' }, { edgeId: 'border / 6' }, { directed: 'endpoint' },
    { fromType:'vertex' }, { arrowDirection: 'reverse' }, { toX: 5 }, { layer:'answer' }]) {
    const bad = structuredClone(store.getState().puzzle);
    Object.assign(bad.problem.lines[id],patch);
    expect(check(bad).errors.map(e => e.failcode)).toContain('unavailable');
  }
});

it('blocks a turn in one edit and restores both original segments on Undo', () => {
  const { s, store, session } = board(pid);
  expect(s.addSymbol(mark('cell-1-1',growthMark.black))).toBe('');
  expect(s.addSymbol(mark('a|b','circle'))).toBe('');
  s.addLine(growthArrow('a|b','cell-0-0'));
  s.addLine(growthArrow('cell-0-0','a'));
  const shape = s.addSymbol(mark('cell-0-0',growthMark.black));
  expect(shape).toBeTruthy();
  const original = store.getState().puzzle;
  expect(Object.values(original.problem.lines)).toHaveLength(2);
  const pending = solverBoard(store.getState());
  expect(s.addSymbol(mark('cell-0-0',growthMark.unused))).toBe(shape);
  expect(pending.matches(store.getState())).toBe(false);
  expect(store.getState().puzzle.problem.lines).toEqual({});
  expect(s.addLine(growthArrow('a','cell-0-0'))).toBe('');
  s.undo();
  expect(store.getState().puzzle).toEqual(original);
  s.redo();
  s.setActiveLayer('answer');
  const shade = (cellId:string) => ({ layer:'answer' as const, cellId, color:'#444444' });
  expect(s.addSurface(shade('cell-0-0'))).toBe('');
  expect(s.addLine({ ...growthArrow('a','A'), layer:'answer' })).toBe('');
  const answer = s.addSurface(shade('a'));
  expect(answer).toBeTruthy();
  s.setActiveLayer('problem');
  s.addSymbol(mark('a',growthMark.black));
  expect(store.getState().puzzle.answer.surfaces).toEqual({});
  s.undo();
  expect(store.getState().puzzle.answer.surfaces[answer].cellId).toBe('a');
  expect(readPresetFile(JSON.parse(writePresetFile(session,'edit'))).session.store.getState().puzzle)
    .toEqual(store.getState().puzzle);
});

const grid = { ...createPuzzleStore().useStore.getState().grid, gridType: 'square' as const,
  rows: 2, cols: 3, marginTop: 1, marginLeft: 2 };
const slots = solverSlots(grid);
const green = (x:number,y:number,item:string) => ({ x,y,item,color:'green' });
const positions = [green(1,1,'square'),green(3,1,'dot'),green(5,1,'square'),
  green(1,3,'dot'),green(3,3,'dot'),green(5,3,'square')];
const reply = (data = positions): KitResult => ({
  kind: pid, status: 'ok', engine:'cspuz', answerKind:'full', solutions:'1', elapsedMs:1,
  raw:{ board:{ height:2, width:3, data } },
});
function fixture() {
  const problem = createEmptyElements();
  const left = slots.cell(0,0), middle = slots.cell(0,1), right = slots.cell(0,2);
  problem.lines.b = { id:'b', ...growthArrow(middle,right) };
  problem.lines.a = { id:'a', ...growthArrow(left,middle) };
  return { problem, left, middle, right, query: () => solverKitUrl(pid,grid,problem),
    read:(result:KitResult) => solverKitResult(pid,grid,problem,result) };
}

it('accepts the required pieces without added squares only with complete arrow checks', () => {
  const { problem } = fixture();
  const schema = constraintCatalog.getSchema(pid)!;
  const check = (skip = false) => runDataDrivenValidation(
    { problem, answer: createEmptyElements() },grid,schema,skip ? { [schema.validation[0].id]:false } : {},null,'grid');
  expect(board(pid).check().complete).toBe(false);
  for (const [y,x] of [[0,0],[0,2],[1,2]]) {
    const id = 'fixed-' + Object.keys(problem.symbols).length;
    problem.symbols[id] = { id, ...mark(slots.cell(y,x),growthMark.black) };
  }
  expect(check().complete).toBe(true);
  expect(check(true).complete).toBe(false);
});

it('uses backward and forward slots separately, even with margins and unordered records', () => {
  const { problem, left, middle, right, query, read } = fixture();
  expect(query()).toMatch(/evolmino\/3\/2\/007005$/);
  expect(Object.values(read(reply()).answer!.surfaces)).toHaveLength(3);
  problem.lines.a = { id:'a', ...growthArrow(middle,left) };
  expect(query).toThrow(UnsupportedSolverInput);
  problem.lines.b = { id:'b', ...growthArrow(right,middle) };
  expect(query()).toMatch(/evolmino\/3\/2\/000057$/);
  expect(() => read(reply())).toThrow(InvalidSolverOutput);
  problem.symbols.s = { ...mark(left,growthMark.unused), id:'s' };
  expect(query).toThrow(UnsupportedSolverInput);
});

it('allows each SDK mark once, excluding only printed and blocked cells', () => {
  const { problem, left, read, query } = fixture();
  problem.symbols.s = { ...mark(left,growthMark.black), id:'s' };
  problem.symbols.d = { ...mark(slots.cell(1,0),growthMark.unused), id:'d' };
  expect(query()).toMatch(/evolmino\/3\/2\/i97005$/);
  const data = positions.filter((_,i) => i !== 0 && i !== 3);
  expect(Object.values(read(reply(data)).answer!.surfaces)).toHaveLength(2);
  for (const bad of [reply(data.slice(1)), reply([...data,data[0]]), reply(), reply([...data,green(0,1,'dot')]),
    reply([...data.slice(1),green(3,1,'fill')]),{ ...reply(data),kind:'nurimaze' }]) {
    expect(() => read(bad)).toThrow(InvalidSolverOutput);
  }
  const partial = read({ ...reply(data.slice(1,2)), solutions:'2+', answerKind:'common' });
  expect(partial.answer).toBeUndefined();
  expect(Object.values(partial.partialAnswer!.surfaces)).toHaveLength(1);
});
