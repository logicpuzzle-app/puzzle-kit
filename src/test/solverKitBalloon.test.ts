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
import { grayClueColor } from '../constraints/helpers/cellBackground';
import { solverBoard } from '../rule-kit/solverBoard';

const pid = 'balloon';
const given = (cellId: string, value: string) => ({
  cellId, value, position: 'center' as const, layer: 'problem' as const, size: 'large' as const, color: '#000',
});
const stroke = (from: string, to: string, wall = false) => {
  const kind = wall ? 'vertex' as const : 'cell' as const;
  return { from, to, lineTarget: wall ? 'edge' as const : 'cell' as const, fromType: kind, toType: kind,
    layer: 'answer' as const, color: '#008000', style: 'solid' as const, thickness: 'normal' as const };
};

const gray = (cellId: string) => ({ cellId, layer: 'problem' as const, color: grayClueColor });

it('keeps area and gray exclusive and invalidates a solve on a rule or position change', () => {
  expect(url(open(pid,true))).toMatch(/balloon\/a\/5\/5\/6uujjg4h6q24m$/);
  const { s, store, session } = board(pid);
  for (const bad of ['0','01','4096','-1']) expect(s.addNumber(given('a|b', bad))).toBe('');
  expect(s.addSurface(gray('cell-9-9'))).toBe('');
  expect(s.addSurface({ ...gray('a|b'), color: '#000' })).toBe('');
  const square = s.addSurface(gray('a|b'));
  expect(square).toBeTruthy();
  expect(url(session)).toMatch(/balloon\/a\/2\/2\/gj$/);
  const id = s.addNumber(given('a|b', '?'));
  expect(id).toBeTruthy();
  expect(url(session)).toMatch(/\/0\.i$/);
  const pending = solverBoard(store.getState());
  expect(s.setSeparateString(true)).toBe(true);
  expect(pending.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/balloon\/2\/2\/0\.i$/);
  s.undo();
  expect(url(session)).toMatch(/balloon\/a\/2\/2\/0\.i$/);
  s.undo();
  expect(store.getState().puzzle.problem.surfaces[square].cellId).toBe('a|b');
  s.redo();
  s.redo();
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(store.getState().puzzle.problem.numbers[id].cellId).toBe('a|b');
  expect(url(session)).toMatch(/\/0i\.$/);
  expect(s.addSurface(gray('a|b'))).toBeTruthy();
  expect(store.getState().puzzle.problem.numbers[id]).toBeUndefined();
  s.setActiveLayer('answer');
  expect(s.setSeparateString(false)).toBe(false);
  expect(s.addNumber({ ...given('A', '1'), layer: 'answer' })).toBe('');
});

it('keeps a knot and an outline independent even with cell, edge and vertex names reused', () => {
  const { s, store, check, session } = board(pid);
  s.addNumber(given('a|b', '?'));
  s.addNumber(given('cell-0-0', '?'));
  s.addSurface(gray('A'));
  s.addSurface(gray('a'));
  expect(s.setSeparateString(true)).toBe(true);
  expect(url(session)).toMatch(/balloon\/2\/2\/6\.\.h$/);
  s.setActiveLayer('answer');
  const cord = s.addLine(stroke('a|b', 'A'));
  const wall = s.addLine(stroke('a', 'b|c', true));
  expect(cord).toBeTruthy();
  expect(wall).toBeTruthy();
  expect(cord).not.toBe(wall);
  expect(s.addLine(stroke('A', 'a|b'))).toBe(cord);
  expect(s.addLine(stroke('b|c', 'a', true))).toBe(wall);
  s.addLine(stroke('a', 'v/6', true));
  s.addLine(stroke('a', 'vertex-99-99', true));
  s.addLine(stroke('cell-0-0', 'a'));
  const solved = store.getState().puzzle;
  expect(solved.answer.lines[wall].edgeId).toBe('border / 2');
  expect(solved.answer.lines[cord].edgeId).toBe('border / 2');
  expect(check().complete).toBe(true);
  s.removeLine(wall);
  expect(check().errors.map(e => e.failcode)).toContain('balloonWalls');
  expect(store.getState().puzzle.answer.lines[cord]).toEqual(solved.answer.lines[cord]);
  s.undo();
  expect(store.getState().puzzle).toEqual(solved);
  const loaded = readPresetFile(JSON.parse(writePresetFile(session,'play'))).session;
  expect(loaded.store.getState().puzzle).toEqual(solved);
  expect(url(loaded)).toEqual(url(session));
  for (const patch of [{ id:'other' },{ from:'a ' },{ toType:'cell' },{ edgeId:'border / 6' },
    { layer:'problem' },{ style:'double' },{ directed:true },{ fromX:0 }]) {
    const bad = structuredClone(solved);
    Object.assign(bad.answer.lines[wall],patch);
    expect(check(bad).errors.map(e => e.failcode)).toContain('unavailable');
  }
});

const grid = { ...createPuzzleStore().useStore.getState().grid, gridType:'square' as const,
  rows:2, cols:3, marginTop:1, marginLeft:2 };
const slots = solverSlots(grid);
const green = (x:number,y:number,item:string) => ({ x,y,item,color:'green' });
const marks = [green(1,2,'line'), green(2,1,'line'), green(3,2,'cross'), green(4,1,'boldWall'),
  green(4,1,'line'), green(5,2,'boldWall'), green(2,3,'line'), green(4,3,'line')];
const reply = (data = marks): KitResult => ({
  kind: pid, status: 'ok', engine: 'cspuz', answerKind: 'full', solutions: '1', elapsedMs: 1,
  raw: { board: { height: 2, width: 3, data } },
});

function example() {
  const problem = createEmptyElements();
  problem.numbers.n = { ...given(slots.cell(1,2),'1'), id:'n' };
  problem.surfaces.n = { ...gray(slots.cell(0,2)), id:'n' };
  const read = (result: KitResult) => solverKitResult(pid,grid,problem,result);
  return { problem, read };
}

it('distinguishes the relaxed and separate rules on a 3×2 board with margins', () => {
  const { problem, read } = example();
  const query = () => solverKitUrl(pid, grid, problem);
  expect(query()).toMatch(/balloon\/a\/3\/2\/40k1$/);
  const answer = read(reply([...marks].reverse())).answer!;
  expect(Object.values(answer.lines)).toHaveLength(7);
  const check = () => runDataDrivenValidation({ problem, answer }, grid, constraintCatalog.getSchema(pid)!, {}, null, 'grid');
  expect(check().complete).toBe(true);
  problem.numbers.n.value = '2';
  expect(check().errors.map(e => e.failcode)).toContain('balloonArea');
  problem.numbers.n.value = '?';
  expect(check().complete).toBe(true);
  problem.ruleParameters = { separateString:true };
  expect(query()).toMatch(/balloon\/3\/2\/40k\.$/);
  expect(check().errors.map(e => e.failcode)).toEqual(['balloonTouch']);
  expect(() => read(reply())).toThrow(InvalidSolverOutput);
  problem.ruleParameters = { sumDigits:3 };
  expect(query).toThrow(UnsupportedSolverInput);
});

it('requires an unambiguous report per side and accepts knots in either order', () => {
  const { read } = example();
  for (const bad of [reply(marks.slice(1)),reply(marks.filter(m => m.item !== 'cross')),reply([...marks,marks[4]]),
    reply([...marks,green(4,1,'cross')]), reply([...marks,green(0,1,'line')]),
    reply([...marks,green(3,3,'pencilLeft')]), { ...reply(),kind:'pencils' }]) {
    expect(() => read(bad)).toThrow(InvalidSolverOutput);
  }
  const partial = read({ ...reply(marks.slice(3,5)), solutions:'2+', answerKind:'common' });
  expect(partial.answer).toBeUndefined();
  expect(Object.values(partial.partialAnswer!.lines)).toHaveLength(2);
});
