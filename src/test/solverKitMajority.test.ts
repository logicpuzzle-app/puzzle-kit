import { expect, it } from 'vitest';
import { board, open, rotateFixture, url } from './roomFixture';
import { createPuzzleStore } from '../store/puzzleStore';
import { createEmptyElements } from '../store/slices/elements/state';
import { solverBoard } from '../rule-kit/solverBoard';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { solverSlots } from '../solver/gridSlots';
import { UnsupportedSolverInput } from '../solver/sdkInput';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';

const symbol = (cellId: string, pointType: 'cell' | 'edge' | 'vertex', symbolType = 'circle') => ({
  cellId, pointType, symbolType, layer: 'problem' as const, size: 'large' as const, rotation: 0, color: '#000000',
});
const shade = (cellId: string) => ({ cellId, color: '#000000', layer: 'answer' as const });
const stroke = (from: string, to: string) => ({
  from, to, lineTarget: 'cell' as const, fromType: 'cell' as const, toType: 'cell' as const,
  layer: 'answer' as const, color: '#008000', style: 'solid' as const, thickness: 'normal' as const,
});

it('serializes current cell, edge and intersection positions, even for reused opaque names', () => {
  expect(url(open('kurarin', true))).toMatch(/kurarin\/4\/4\/c00c08001000000100c00c00c$/);
  expect(url(open('sansaroad', true))).toMatch(/sansaroad\/5\/5\/0040000c00000000100000018e000430000003000$/);
  const { s, session, store, check } = board('kurarin');
  expect(() => url(session)).toThrow(UnsupportedSolverInput);
  expect(s.addSymbol(symbol('a|b','vertex'))).toBe('');
  expect(s.addSymbol(symbol('v/6','edge'))).toBe('');
  expect(s.addSymbol(symbol('cell-0-1','cell'))).toBe('');
  const cell = s.addSymbol(symbol('a','cell','circle-filled'));
  expect(cell).toBeTruthy();
  expect(() => url(session)).toThrow(/white or gray/);
  expect(s.addSymbol(symbol('a','cell'))).toBe(cell);
  expect(url(session)).toMatch(/kurarin\/2\/2\/0000c$/);
  const vertex = s.addSymbol(symbol('a','vertex'));
  expect(vertex).toBeTruthy();
  expect(vertex).not.toBe(cell);
  expect(url(session)).toMatch(/\/00c0c$/);
  const pending = solverBoard(store.getState());
  const edge = s.addSymbol(symbol('border / 1','edge','circle-gray'));
  expect(edge).toBeTruthy();
  expect(pending.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/\/20c0c$/);
  s.undo();
  expect(store.getState().puzzle.problem.symbols[vertex].cellId).toBe('a');
  expect(url(session)).toMatch(/\/00c0c$/);
  const before = solverBoard(store.getState());
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(before.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/\/c0c00$/);
  for (const patch of [{ cellId: 'a ' }, { pointType: 'edge' }, { id: 'unknown' }, { symbolType: 'triangle' }]) {
    const bad = structuredClone(store.getState().puzzle);
    Object.assign(bad.problem.symbols[cell], patch);
    expect(check(bad).errors.map(e => e.failcode)).toContain('unavailable');
  }
});

it('removes both incident segments in one shade edit and restores the same IDs', () => {
  const { s, session, store, check } = board('kurarin');
  s.addSymbol(symbol('a','vertex'));
  s.setActiveLayer('answer');
  const segment = s.addLine(stroke('a|b','cell-0-0'));
  expect(segment).toBeTruthy();
  expect(s.addLine(stroke('cell-0-0','a|b'))).toBe(segment);
  expect(s.addLine(stroke('a|b','a'))).toBe('');
  s.addLine(stroke('cell-0-0','a'));
  s.addLine(stroke('a','A'));
  s.addLine(stroke('A','a|b'));
  const loop = store.getState().puzzle;
  expect(check().complete).toBe(true);
  const black = s.addSurface(shade('a|b'));
  expect(black).toBeTruthy();
  expect(Object.values(store.getState().puzzle.answer.lines)).toHaveLength(2);
  expect(check().errors.map(e => e.failcode)).toContain('fillLoopDegree');
  s.undo();
  expect(store.getState().puzzle).toEqual(loop);
  s.redo();
  expect(store.getState().puzzle.answer.surfaces[black].cellId).toBe('a|b');
  s.addLine(stroke('a|b','cell-0-0'));
  expect(store.getState().puzzle.answer.surfaces[black]).toBeUndefined();
  s.addLine(stroke('A','a|b'));
  expect(check().complete).toBe(true);
  const loaded = readPresetFile(JSON.parse(writePresetFile(session,'play'))).session;
  expect(loaded.store.getState().puzzle).toEqual(store.getState().puzzle);
  for (const patch of [{ edgeId: 'border / 7' }, { toType: 'vertex' }, { to: 'a' }, { id: 'changed' }]) {
    const bad = structuredClone(loop);
    Object.assign(bad.answer.lines[segment], patch);
    expect(check(bad).errors.map(e => e.failcode)).toContain('unavailable');
  }
});

it('keeps Sansa triangles white without treating edge marks as cell clues', () => {
  const { s, store, check } = board('sansaroad');
  expect(s.addSymbol(symbol('a','cell'))).toBe('');
  expect(s.addSymbol(symbol('a','vertex','triangle'))).toBe('');
  expect(s.addSymbol(symbol('a','vertex','circle-filled'))).toBeTruthy();
  s.setActiveLayer('answer');
  for (const id of ['a|b','a','A','cell-0-0']) expect(s.addSurface(shade(id))).toBeTruthy();
  expect(check().complete).toBe(true);
  const allBlack = store.getState().puzzle;
  s.setActiveLayer('problem');
  expect(s.addSymbol(symbol('a','cell','triangle'))).toBeTruthy();
  expect(Object.values(store.getState().puzzle.answer.surfaces)).toHaveLength(3);
  expect(check().errors.map(e => e.failcode)).toContain('fillRoadDegree');
  s.setActiveLayer('answer');
  expect(s.addSurface(shade('a'))).toBe('');
  s.undo();
  expect(store.getState().puzzle).toEqual(allBlack);
});

const grid = { ...createPuzzleStore().useStore.getState().grid, gridType: 'square' as const,
  rows: 2, cols: 2, marginTop: 1, marginLeft: 2 };
const green = (x: number, y: number, item: string) => ({ x,y,item,color:'green' });
const dots = [green(1,1,'dot'),green(3,1,'dot'),green(1,3,'dot'),green(3,3,'dot')];
const lines = [green(1,2,'line'),green(3,2,'line'),green(2,1,'line'),green(2,3,'line')];
const reply = (kind: string, data: typeof dots): KitResult => ({
  kind, status:'ok', engine:'cspuz', answerKind:'full', solutions:'1', elapsedMs:1,
  raw: { board: { height:2, width:2, data } },
});

it('requires coverage for every white cell and every eligible side of a complete loop', () => {
  const kind = 'kurarin', problem = createEmptyElements();
  problem.symbols.w = { id:'w', ...symbol(solverSlots(grid).cell(1,1),'cell') };
  const read = (result: KitResult) => solverKitResult(kind, grid, problem, result);
  const valid = [...dots,...lines];
  expect(Object.values(read(reply(kind,[...valid].reverse())).answer!.lines)).toHaveLength(4);
  for (const bad of [valid.slice(1),valid.slice(0,-1),[...valid,lines[0]],[...valid,green(1,0,'cross')],
    [...dots, ...lines.slice(1), green(1,2,'cross')], dots.map(m => ({ ...m, item:'fill' }))]) {
    expect(() => read(reply(kind, bad))).toThrow(InvalidSolverOutput);
  }
  expect(() => read(reply('sansaroad',valid))).toThrow(InvalidSolverOutput);
  const part = read({ ...reply(kind,lines.slice(1)), solutions:'2+', answerKind:'common' });
  expect(part.answer).toBeUndefined();
  expect(Object.values(part.partialAnswer!.lines)).toHaveLength(3);
});

it('rejects missing, duplicate or wrong-kind Sansa Road fills', () => {
  const kind = 'sansaroad', problem = createEmptyElements();
  const read = (data: typeof dots) => solverKitResult(kind,grid,problem,reply(kind,data));
  const black = dots.map(m => ({ ...m, item:'fill' }));
  expect(Object.values(read(black).answer!.surfaces)).toHaveLength(4);
  for (const bad of [dots, black.slice(1), [...black, dots[0]], [...black, lines[0]], [...black,green(0,1,'dot')]]) {
    expect(() => read(bad)).toThrow(InvalidSolverOutput);
  }
  problem.symbols.t = { id:'t', ...symbol(solverSlots(grid).cell(0,0),'cell','triangle') };
  expect(() => read(black)).toThrow(InvalidSolverOutput);
});
