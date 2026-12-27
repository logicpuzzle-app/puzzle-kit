import { expect, it } from 'vitest';
import { board, open, rotateFixture, url } from './roomFixture';
import { draftPiece, shapeBank } from '../constraints/helpers/shapeBank';
import { createEmptyElements } from '../store/slices/elements/state';
import { createPuzzleStore } from '../store/puzzleStore';
import { solverSlots } from '../solver/gridSlots';
import { solverKitUrl, UnsupportedSolverInput } from '../solver/sdkInput';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';
import { runDataDrivenValidation } from '../constraints/validators';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { solverBoard } from '../rule-kit/solverBoard';

const pid = 'statuepark';
const mark = (cellId: string, symbolType = 'circle-filled') => ({
  cellId, symbolType, pointType: 'cell' as const, rotation: 0, color: '#000000', layer: 'problem' as const, size: 'large' as const,
});
const shade = (cellId: string) => ({ cellId, color: '#444444', layer: 'answer' as const });

it('trims editor drawings but never silently repairs a saved piece', () => {
  expect(draftPiece('..../.##./..#./....')).toEqual({ picture:'##/.#', area:3, code:'22q' });
  expect(draftPiece('.#/#.')).toBeUndefined();
  const valid = ['#','###/.#.','###/.#.'];
  expect(shapeBank({ shapeBank:valid })?.map(p => p.picture)).toEqual(valid);
  const { session, s } = board(pid);
  expect(s.setShapeBank(valid)).toBe(true);
  const file = JSON.parse(writePresetFile(session,'edit'));
  for (const bad of [['##/.'],['.#/#.'],['.#'],['# '.repeat(2)],[''],['#'.repeat(36)],['#',null],{},null]) {
    const next = structuredClone(file);
    next.board.state.problem.ruleParameters.shapeBank = bad;
    expect(() => readPresetFile(next)).toThrow();
    expect(s.setShapeBank(bad as string[])).toBe(false);
  }
  expect(s.setShapeBank([])).toBe(true);
  expect(() => url(session)).toThrow(/piece/);
  expect(board('kurarin').s.setShapeBank(valid)).toBe(false);
});

it('preserves duplicate pieces independently of cell references and invalidates old solver work', () => {
  expect(url(open(pid,true))).toMatch(/statuepark\/5\/5\/813471640\/4\/32t\/23mg\/22u\/11g$/);
  const { s, session, store, check } = board(pid);
  const pieces = ['#'];
  expect(s.setShapeBank(pieces)).toBe(true);
  pieces[0] = '#.#';
  const id = s.addSymbol(mark('a|b'));
  expect(id).toBeTruthy();
  expect(s.addSymbol({ ...mark('a'), pointType:'vertex' })).toBe('');
  expect(s.addSymbol(mark('cell-3-1'))).toBe('');
  expect(s.addSymbol({ ...mark('a'), rotation:90 })).toBe('');
  expect(check().complete, JSON.stringify(check())).toBe(true);
  const state = store.getState();
  const incomplete = runDataDrivenValidation(state.puzzle, state.grid, session.schema,
    { [session.schema.validation[0].id]: false }, state.topology, 'topology');
  expect(incomplete.complete).toBe(false);
  expect(incomplete.undecided).toBe(true);
  expect(url(session)).toMatch(/statuepark\/2\/2\/i0\/1\/11g$/);
  const pending = solverBoard(store.getState());
  expect(s.setShapeBank(['#','#'])).toBe(true);
  expect(pending.matches(store.getState())).toBe(false);
  expect(check().errors.map(e => e.failcode)).toContain('bankMatch');
  const loaded = readPresetFile(JSON.parse(writePresetFile(session,'edit'))).session;
  expect(loaded.store.getState().puzzle).toEqual(store.getState().puzzle);
  s.undo();
  expect(check().complete, JSON.stringify(check())).toBe(true);
  s.redo();
  expect(store.getState().puzzle.problem.symbols[id].cellId).toBe('a|b');
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/\/0i\/2\/11g\/11g$/);
  s.setActiveLayer('answer');
  expect(s.setShapeBank([])).toBe(false);
  expect(s.addSurface(shade('a|b'))).toBe('');
  expect(s.addSurface(shade('a'))).toBeTruthy();
  expect(check().errors.map(e => e.failcode)).toEqual(['parkWhite']);
  s.setActiveLayer('problem');
  const before = store.getState().puzzle;
  expect(s.addSymbol(mark('a','circle'))).toBeTruthy();
  expect(store.getState().puzzle.answer.surfaces).toEqual({});
  s.undo();
  expect(store.getState().puzzle).toEqual(before);
});

const grid = { ...createPuzzleStore().useStore.getState().grid, gridType:'square' as const,
  rows:2, cols:3, marginTop:1, marginLeft:2 };
const slots = solverSlots(grid);
const green = (x:number, y:number, item:string) => ({ x,y,item,color:'green' });
const data = [green(3,1,'block'),green(5,1,'dot'),green(3,3,'dot'),green(5,3,'dot')];
const reply = (items=data): KitResult => ({
  kind:'statue_park', status:'ok', engine:'cspuz', answerKind:'full', solutions:'1', elapsedMs:1,
  raw: { board:{ height:2, width:3, data:items } },
});

it('omits both circle colors from the SDK grid and checks every remaining cell once', () => {
  const problem = createEmptyElements();
  problem.symbols.a = { id:'a',...mark(slots.cell(0,0)) };
  problem.symbols.b = { id:'b',...mark(slots.cell(1,0),'circle-empty') };
  problem.ruleParameters = { shapeBank:['#/#'] };
  const query = () => solverKitUrl(pid,grid,problem);
  expect(query()).toMatch(/statuepark\/3\/2\/i9\/1\/12o$/);
  const read = (result: KitResult) => solverKitResult(pid,grid,problem,result);
  expect(Object.values(read(reply()).answer!.surfaces).map(s => s.cellId)).toEqual([slots.cell(0,1)]);
  for (const bad of [reply(data.slice(0,-1)),reply([...data,data[3]]),reply([...data,green(1,1,'block')]),
    reply([...data,green(1,3,'dot')]),reply([...data,green(0,1,'dot')]),reply(data.slice(1)),
    reply([green(3,1,'fill'), ...data.slice(1)]),{ ...reply(), kind:'evolmino' }]) {
    expect(() => read(bad)).toThrow(InvalidSolverOutput);
  }
  const part = read({ ...reply(data.slice(0,1)), answerKind:'common', solutions:'2+' });
  expect(part.answer).toBeUndefined();
  expect(Object.values(part.partialAnswer!.surfaces)).toHaveLength(1);
  problem.ruleParameters.shapeBank = ['#'];
  expect(() => read(reply())).toThrow(InvalidSolverOutput);
  problem.ruleParameters = { shapeBank:['#'], separateString:true };
  expect(query).toThrow(UnsupportedSolverInput);
});
