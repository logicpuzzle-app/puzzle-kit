import { mazeSymbol } from '../constraints/helpers/fillMarks';
import { board, rotateFixture, url } from './roomFixture';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { expect, it } from 'vitest';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { createRuleSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { solverSlots } from '../solver/gridSlots';
import { solverKitUrl, UnsupportedSolverInput } from '../solver/sdkInput';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';
import { createEmptyElements } from '../store/slices/elements/state';

const grid = { ...createRuleSession(constraintCatalog.getSchema('creek')!, true).store.getState().grid,
  rows: 2, cols: 2, marginTop: 2, marginLeft: 1 };
const slots = solverSlots(grid);
const mark = (x: number, y: number, item: string) => ({ color: 'green', item, x, y });
const result = (...data: ReturnType<typeof mark>[]): KitResult => ({
  kind: 'mines', engine: 'cspuz', status: 'ok', solutions: '1', answerKind: 'full', elapsedMs: 10,
  raw: { board: { width: 2, height: 2, data } },
});
const hint = (id: string, cellId: string, value: string) => ({
  id, cellId, layer: 'problem' as const, value, position: 'center' as const, color: '#000000', size: 'large' as const,
});

it('does not silently merge two room totals, stale vertex marks or duplicated symbols', () => {
  const problem = createEmptyElements();
  problem.numbers.a = hint('a', slots.cell(0, 0), '2');
  expect(solverKitUrl('stostone', grid, problem)).toContain('stostone/2/2/');
  problem.numbers.b = hint('b', slots.cell(1, 1), '1');
  expect(() => solverKitUrl('stostone', grid, problem)).toThrow(UnsupportedSolverInput);
  for (const pid of ['creek', 'yinyang']) {
    const state = createRuleSession(constraintCatalog.getSchema(pid)!, true).store.getState();
    const input = solverBoard(state);
    const encode = () => solverKitUrl(pid, input.grid, input.problem);
    const first = Object.values(input.problem.symbols)[0];
    input.problem.symbols.another = { ...first, id: 'another' };
    expect(encode).toThrow(UnsupportedSolverInput);
    delete input.problem.symbols.another;
    first.pointType = pid === 'creek' ? 'cell' : 'vertex';
    expect(encode).toThrow(UnsupportedSolverInput);
    first.pointType = pid === 'creek' ? 'vertex' : 'cell';
    first.cellId = 'unknown-99-99';
    expect(encode).toThrow(UnsupportedSolverInput);
  }
});

it('keeps confirmed white dots in an all-white solution and rejects contradictory or example marks', () => {
  const problem = createEmptyElements();
  problem.numbers.a = hint('a', slots.cell(0, 0), '0');
  const solve = (input: KitResult) => solverKitResult('minesweeper', grid, problem, input);
  const dots = [mark(3, 1, 'dot'), mark(1, 3, 'dot'), mark(3, 3, 'dot')];
  const white = result(...dots);
  const answer = solve(white);
  expect(answer.status).toBe('solved');
  const marks = Object.values(answer.answer!.surfaces);
  expect(marks.map(m => m.cellId)).toEqual([slots.cell(0, 1), slots.cell(1, 0), slots.cell(1, 1)]);
  expect(marks.every(m => m.displayMode === 'dot')).toBe(true);
  expect(solve({ ...white, answerKind: 'example', solutions: '2+' })).toEqual({
    success: false, status: 'multiple', solutionCount: 2, time: 10,
  });
  for (const wrong of [mark(1, 1, 'filledCircle'), mark(3, 1, 'filledCircle'), dots[0], mark(5, 1, 'dot')])
    expect(() => solve(result(...dots, wrong))).toThrow(InvalidSolverOutput);
  problem.numbers.a.value = '1';
  const black = mark(3, 1, 'filledCircle');
  expect(solve(result(black, ...dots.slice(1))).status).toBe('solved');
  expect(() => solve(result(black, ...dots))).toThrow(InvalidSolverOutput);
  expect(() => solve(white)).toThrow(InvalidSolverOutput);
});

it('never replaces an exact zero with a positive Tasquare clue', () => {
  const problem = createEmptyElements();
  problem.numbers.a = hint('a', slots.cell(0, 0), '0');
  expect(() => solverKitUrl('tasquare', grid, problem)).toThrow(UnsupportedSolverInput);
  problem.numbers.a.value = '?';
  expect(solverKitUrl('tasquare', grid, problem)).toMatch(/tasquare\/2\/2\/\.i$/);
  const clues = [mark(3, 1, 'dot'), mark(3, 3, 'block')];
  expect(() => solverKitResult('tasquare', grid, problem, result(...clues))).toThrow(InvalidSolverOutput);
  expect(solverKitResult('tasquare', grid, problem, result(mark(3, 1, 'block'))).status).toBe('solved');
});

it('packs both the printed color and area and refuses contradicting shading', () => {
  const problem = createEmptyElements();
  problem.numbers.a = { ...hint('a', slots.cell(0, 0), '2'), clueShade: 'black' };
  problem.numbers.b = { ...hint('b', slots.cell(1, 0), '?'), clueShade: 'white' };
  expect(solverKitUrl('lightshadow', grid, problem)).toMatch(/lightshadow\/2\/2\/5g0g$/);
  expect(() => solverKitResult('lightshadow', grid, problem, result(mark(3, 1, 'block'), mark(1, 1, 'dot'))))
    .toThrow(InvalidSolverOutput);
  const solved = solverKitResult('lightshadow', grid, problem, result(mark(3, 1, 'block')));
  expect(solved.status).toBe('solved');
  expect(Object.values(solved.answer!.surfaces).map(s => s.cellId)).toEqual([slots.cell(0, 1)]);
  delete problem.numbers.b.clueShade;
  expect(() => solverKitUrl('lightshadow', grid, problem)).toThrow(UnsupportedSolverInput);
  expect(() => solverKitUrl('invlitso', grid, problem)).toThrow(UnsupportedSolverInput);
});

it('keeps a literal Dominion letter separate from ordinary printed digits', () => {
  const problem = createEmptyElements();
  problem.numbers.a = hint('a', slots.cell(0, 0), 'Z');
  expect(solverKitUrl('dominion', grid, problem)).toMatch(/dominion\/2\/2\/-1ai$/);
  for (const bad of ['1', '?', 'XY', ' A', '', 'a']) {
    problem.numbers.a.value = bad;
    expect(() => solverKitUrl('dominion', grid, problem)).toThrow(UnsupportedSolverInput);
  }
});

it('drops only the extra perimeter of a complete tent board and checks every playable slot', () => {
  const problem = createEmptyElements();
  problem.symbols.tree = { id: 'tree', layer: 'problem', pointType: 'cell', cellId: slots.cell(0, 0),
    color: '#155032', symbolType: 'treePine', rotation: 0, size: 'large' };
  const triangle = mark(5, 3, 'triangle');
  const others = [mark(3, 5, 'dot'), mark(5, 5, 'dot')];
  const links = [mark(4, 3, 'line'), mark(3, 4, 'cross')];
  const solve = (...data: ReturnType<typeof mark>[]) => solverKitResult('tents', grid, problem, {
    ...result(), kind: 'tents', raw: { board: { height: 3, width: 3, data } },
  });
  const answer = solve(triangle, ...others, ...links).answer!;
  expect(Object.values(answer.surfaces).map(s => s.cellId)).toEqual([slots.cell(0, 1)]);
  expect(Object.keys(answer.lines)).toEqual([]);
  for (const records of [
    [triangle], [triangle, triangle, ...others], [mark(1, 1, 'triangle'), ...others],
    [mark(3, 3, 'triangle'), ...others], [mark(5, 3, 'filledCircle'), ...others],
    [triangle, ...others, ...links, ...links], [triangle, ...others, mark(2, 3, 'line')],
  ]) expect(() => solve(...records)).toThrow(InvalidSolverOutput);
});

it('refuses a broken side or quota even when the other inputs could be encoded', () => {
  const problem = createEmptyElements();
  problem.rowClues = { left: { row: 0, values: [0] }, right: { row: 0, side: 'right', values: [1] } };
  expect(() => solverKitUrl('snake', grid, problem)).toThrow(UnsupportedSolverInput);
  problem.rowClues.right.values = [0];
  const both = solverKitUrl('snake', grid, problem);
  delete problem.rowClues.left;
  expect(solverKitUrl('snake', grid, problem)).toBe(both);
  problem.rowClues.right.row = 2;
  expect(() => solverKitUrl('snake', grid, problem)).toThrow(UnsupportedSolverInput);
  delete problem.rowClues;
  for (const clusterSize of [0, 3, 1.5, NaN]) {
    problem.ruleParameters = { clusterSize };
    expect(() => solverKitUrl('starbattle', grid, problem)).toThrow(UnsupportedSolverInput);
  }
});

it('maps interior and endpoint circles to fixed snake cells without duplicating the givens', () => {
  const problem = createEmptyElements();
  problem.symbols.end = { id: 'end', layer: 'problem', pointType: 'cell', cellId: slots.cell(0, 0),
    color: '#000', symbolType: 'circle-filled', rotation: 0, size: 'large' };
  problem.symbols.turn = { ...problem.symbols.end, id: 'turn', cellId: slots.cell(0, 1), symbolType: 'circle' };
  const data = [mark(3, 3, 'block'), mark(5, 3, 'block'), mark(3, 5, 'dot'), mark(5, 5, 'block')];
  const solve = () => solverKitResult('snake', grid, problem, {
    ...result(), kind: 'snake', raw: { board: { width: 3, height: 3, data } },
  });
  expect(Object.values(solve().answer!.surfaces).map(s => s.cellId)).toEqual([slots.cell(1, 1)]);
  data[1] = mark(5, 3, 'dot');
  expect(solve).toThrow(InvalidSolverOutput);
});

it('accepts precisely the paired black blocks printed by the Tetrochain Y adapter', () => {
  const problem = createEmptyElements();
  const solve = (...data: ReturnType<typeof mark>[]) =>
    solverKitResult('tetrochain', grid, problem, { ...result(...data), kind: 'tetrochain_y' });
  const squares = [[1, 1], [3, 1], [1, 3], [3, 3]].map(([x, y]) => mark(x, y, 'block'));
  const doubles = [...squares, ...squares];
  const answer = solve(...doubles).answer!;
  expect(Object.keys(answer.surfaces)).toHaveLength(4);
  for (const invalid of [squares, doubles.slice(1), doubles.slice(1, -1),
    [...doubles, squares[1]], [...doubles, mark(1, 1, 'dot')]]) {
    expect(() => solve(...invalid)).toThrow(InvalidSolverOutput);
  }
  problem.numbers.given = { ...hint('given', slots.cell(0, 0), '?'), direction: 4 };
  expect(() => solve(...doubles)).toThrow(InvalidSolverOutput);
});

it('encodes literal zero, a high arrow count and unknown counts without changing their directions', () => {
  const problem = createEmptyElements();
  const encode = () => solverKitUrl('yajikazu', grid, problem);
  const a = hint('a', slots.cell(0, 0), '0');
  problem.numbers.a = { ...a, direction: 1 };
  problem.numbers.b = { ...hint('b', slots.cell(0, 1), '16'), direction: 3 };
  problem.numbers.c = hint('c', slots.cell(1, 0), '?');
  problem.numbers.d = { ...hint('d', slots.cell(1, 1), '?'), direction: 2 };
  expect(encode()).toMatch(/yajikazu\/2\/2\/108100\.2\.$/);
  problem.numbers.a = a;
  expect(encode).toThrow(UnsupportedSolverInput);
  problem.numbers.a = { ...a, angle: 30, direction: 1 };
  expect(encode).toThrow(UnsupportedSolverInput);
});

it.each(['nothree', 'tetrochaink', 'guidearrow'])('%s never hides an unresolved or duplicate point in its SDK request', pid => {
  const input = solverBoard(createRuleSession(constraintCatalog.getSchema(pid)!, true).store.getState());
  const encode = () => solverKitUrl(pid, input.grid, input.problem);
  const symbols = input.problem.symbols;
  const sample = Object.values(symbols).find(s => pid === 'guidearrow'
    ? s.symbolType === 'text-clue:★' : s.pointType === 'edge')!;
  expect(encode()).toContain('/5/5/');
  symbols.extra = { ...sample, id: 'extra' };
  expect(encode).toThrow(UnsupportedSolverInput);
  delete symbols.extra;
  sample.cellId = 'retired-point';
  expect(encode).toThrow(UnsupportedSolverInput);
});
it('accepts unequal Disconnection groups only with a complete report for the right puzzle', () => {
  const g = { ...grid, rows: 2, cols: 5 };
  const sites = solverSlots(g);
  const problem = createEmptyElements();
  const roomMap: Record<string, number> = {};
  const data = ['#.###', '###.#'].flatMap((row, r) => [...row].map((v, c) => {
    roomMap[sites.cell(r,c)] = r;
    return mark(2*c+1, 2*r+1, v === '#' ? 'block' : 'dot');
  }));
  problem.roomMap = roomMap;
  const reply = (items: typeof data, kind = 'disco'): KitResult => ({
    ...result(), kind, raw: { board: { width: 5, height: 2, data: items } },
  });
  const solve = (input: KitResult) => solverKitResult('disco',g,problem,input);
  expect(solverKitUrl('disco',g,problem)).toMatch(/disco\/5\/2\/00v$/);
  const out = solve(reply(data));
  expect(out.status).toBe('solved');
  expect(Object.values(out.answer!.surfaces)).toHaveLength(8);
  expect(() => solve(reply(data, 'inverse_litso'))).toThrow(InvalidSolverOutput);
  expect(() => solve(reply(data.filter(d => d.item !== 'dot')))).toThrow(InvalidSolverOutput);
  expect(() => solve(reply([...data,data[0]]))).toThrow(InvalidSolverOutput);
  for (const wrong of [mark(2,1,'cross'), mark(1,1,'fill'), mark(1,1,'dot'), mark(11,1,'block')])
    expect(() => solve(reply([wrong, ...data.slice(1)]))).toThrow(InvalidSolverOutput);
  const common = { ...reply(data.slice(0,1)), solutions: '2+' as const, answerKind: 'common' as const };
  expect(solve(common)).toMatchObject({ success: false, status: 'multiple' });
  problem.numbers.clue = hint('clue', sites.cell(0,0), '2');
  expect(() => solverKitUrl('disco',g,problem)).toThrow(UnsupportedSolverInput);
});

it('uses only the live room boundaries of Disconnection, with no compulsory number', () => {
  const { session, store, s } = board('disco');
  const view = solverBoard(store.getState());
  expect(url(session)).toMatch(/disco\/2\/2\/00$/);
  const id = s.addLine({ edgeId: 'border / 1', layer: 'problem', lineTarget: 'wall', style: 'solid',
    thickness: 'normal', color: '#000000' });
  expect(id).toBeTruthy();
  expect(view.matches(store.getState())).toBe(false);
  expect(url(session)).toMatch(/disco\/2\/2\/g0$/);
  const changed = store.getState().puzzle;
  s.undo();
  expect(url(session)).toMatch(/disco\/2\/2\/00$/);
  s.redo();
  expect(store.getState().puzzle).toEqual(changed);
  const { session: restored } = readPresetFile(JSON.parse(writePresetFile(session, 'edit')));
  expect(restored.store.getState().puzzle.problem.lines[id].edgeId).toBe('border / 1');
  const rotated = rotateFixture(s.topology!);
  store.setState({ topology: rotated });
  expect(url(session)).toMatch(/disco\/2\/2\/80$/);
  const stale = structuredClone(rotated);
  stale.edges.delete('border / 1');
  store.setState({ topology: stale });
  expect(() => url(session)).toThrow();
});

it('requires one report per cell for a unique Cross the Streams solution', () => {
  const problem = createEmptyElements();
  const run = (r: KitResult) => solverKitResult('cts', grid, problem, r);
  const cells = [mark(1, 1, 'block'), mark(1, 3, 'dot'), mark(3, 1, 'block'), mark(3, 3, 'dot')];
  const sdk = (...data: typeof cells) => ({ ...result(...data), kind: 'cross_the_streams' });
  const one = run(sdk(...cells));
  expect(one.status).toBe('solved');
  expect(Object.values(one.answer!.surfaces).map(s => s.cellId)).toEqual([slots.cell(0, 0), slots.cell(0, 1)]);
  expect(() => run(result(...cells))).toThrow(InvalidSolverOutput);
  expect(() => run(sdk(...cells.slice(0, 3)))).toThrow(InvalidSolverOutput);
  for (const bad of [cells[1], mark(2, 3, 'dot'), mark(3, 3, 'fill'), mark(5, 3, 'dot')])
    expect(() => run(sdk(...cells.slice(0, 3), bad))).toThrow(InvalidSolverOutput);
  const common = { ...sdk(cells[0]), solutions: '2+', answerKind: 'common' } as const;
  const many = run(common);
  expect(many.status).toBe('multiple');
  expect(Object.values(many.partialAnswer!.surfaces).map(s => s.cellId)).toEqual([slots.cell(0, 0)]);
  expect(() => run({ ...common, raw: sdk(cells[0], cells[0]).raw })).toThrow(InvalidSolverOutput);
});

it('binds maze clues, color and room walls by current kind and rejects incomplete or contradictory replies', () => {
  const pid = 'nurimaze';
  const { session, store, s, check } = board(pid);
  const put = (cellId: string, symbolType: string) => s.addSymbol({
    cellId, symbolType, layer: 'problem', pointType: 'cell', size: 'large', rotation: 0, color: '#000000',
  });
  const start = put('a|b', mazeSymbol.start);
  const goal = put('a', mazeSymbol.goal);
  const circle = put('A', mazeSymbol.circle);
  for (const edgeId of ['border / 1', 'border / 6']) {
    expect(s.addLine({ edgeId, layer: 'problem', lineTarget: 'wall', style: 'solid',
      thickness: 'normal', color: '#000000' })).toBeTruthy();
  }
  expect(url(session)).toMatch(/nurimaze\/2\/2\/g81532$/);
  const view = solverBoard(store.getState());
  const run = (r: KitResult) => solverKitResult(pid, view.grid, view.problem, r);
  const cells = [mark(1, 1, 'dot'), mark(3, 1, 'fill'), mark(1, 3, 'dot'), mark(3, 3, 'dot')];
  const reply = (...data: typeof cells) => ({ ...result(...data), kind: pid });
  const solved = run(reply(...cells));
  expect(solved.status).toBe('solved');
  expect(Object.values(solved.answer!.surfaces).map(v => v.cellId)).toEqual([solverSlots(view.grid).cell(0, 1)]);
  expect(() => run(result(...cells))).toThrow(InvalidSolverOutput);
  expect(() => run(reply(...cells.slice(1)))).toThrow(InvalidSolverOutput);
  expect(() => run(reply(...cells, cells[0]))).toThrow(InvalidSolverOutput);
  expect(() => run(reply(mark(1, 1, 'fill'), ...cells.slice(1)))).toThrow(InvalidSolverOutput);
  expect(() => run(reply(mark(1, 1, 'circle'), ...cells.slice(1)))).toThrow(InvalidSolverOutput);
  expect(run({ ...reply(...cells), solutions: '2+', answerKind: 'example' }).partialAnswer).toBeUndefined();

  const fill = { layer: 'answer' as const, color: '#000000' };
  expect(s.addSurface({ ...fill, cellId: 'a|b' })).toBe('');
  const ink = s.addSurface({ ...fill, cellId: 'cell-0-0' });
  expect(check().errors).toHaveLength(0);
  const before = store.getState().puzzle;
  const { session: restored } = readPresetFile(JSON.parse(writePresetFile(session, 'play')));
  expect(url(restored)).toBe(url(session));
  expect(restored.store.getState().puzzle.answer.surfaces[ink].cellId).toBe('cell-0-0');
  put('A', mazeSymbol.triangle);
  expect(check().errors.length).toBeGreaterThan(0);
  s.undo();
  expect(store.getState().puzzle.problem.symbols[circle].cellId).toBe('A');
  expect(put('cell-0-0', mazeSymbol.start)).toBe(start);
  expect(view.matches(store.getState())).toBe(false);
  expect(store.getState().puzzle.answer.surfaces[ink]).toBeUndefined();
  expect(store.getState().puzzle.problem.symbols[goal].cellId).toBe('a');
  s.undo();
  expect(store.getState().puzzle).toEqual(before);
  store.setState({ topology: rotateFixture(s.topology!) });
  expect(url(session)).toMatch(/nurimaze\/2\/2\/8g2351$/);
  const bad = structuredClone(view.problem);
  const [symbol] = Object.values(bad.symbols);
  for (const update of [{ pointType: 'edge' as const }, { cellId: 'cell-96-42' }, { rotation: 90 },
    { symbolType: 'question' }, { id: 'missing' }]) {
    const symbols = { ...bad.symbols, [symbol.id]: { ...symbol, ...update } };
    expect(() => solverKitUrl(pid, view.grid, { ...bad, symbols })).toThrow(UnsupportedSolverInput);
  }
});

it('allows a shared S/G in manual play, then splits it and can undo both changes', () => {
  const { session, store, s } = board('nurimaze');
  const put = (cellId: string, symbolType: string) => s.addSymbol({
    cellId, symbolType, layer: 'problem', pointType: 'cell', size: 'large', rotation: 0, color: '#000000',
  });
  put('A', mazeSymbol.start);
  expect(() => url(session)).toThrow(UnsupportedSolverInput);
  put('a', mazeSymbol.goal);
  const before = store.getState().puzzle;
  const both = put('a|b', mazeSymbol.both);
  expect(Object.keys(store.getState().puzzle.problem.symbols)).toEqual([both]);
  expect(() => url(session)).toThrow(/distinct cells/);
  const merged = store.getState().puzzle;
  const start = put('cell-0-0', mazeSymbol.start);
  const split = store.getState().puzzle;
  expect(split.problem.symbols[both]).toMatchObject({ cellId: 'a|b', symbolType: mazeSymbol.goal });
  expect(split.problem.symbols[start]).toMatchObject({ cellId: 'cell-0-0', symbolType: mazeSymbol.start });
  expect(url(session)).toMatch(/nurimaze\/2\/2\/00216$/);
  s.undo();
  expect(store.getState().puzzle).toEqual(merged);
  s.undo();
  expect(store.getState().puzzle).toEqual(before);
  s.redo();
  s.redo();
  expect(store.getState().puzzle).toEqual(split);
});
