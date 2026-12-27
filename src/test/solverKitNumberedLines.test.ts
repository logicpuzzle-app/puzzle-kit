import { expect, it } from 'vitest';
import { createPuzzleStore } from '../store/puzzleStore';
import { createEmptyElements } from '../store/slices/elements/state';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { runDataDrivenValidation } from '../constraints/validators';
import { getCellIndexMap } from '../utils/gridUtils';
import { solverSlots } from '../solver/gridSlots';
import { solverKitUrl, UnsupportedSolverInput } from '../solver/sdkInput';
import { solverKitResult, InvalidSolverOutput, type KitResult } from '../solver/sdkResult';
import { lattice } from '../constraints/helpers/lattice';
import { readPresetFile, writePresetFile } from '../rule-kit/presetFile';
import { createRuleSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';

const grid = { ...createPuzzleStore().useStore.getState().grid, gridType: 'square' as const,
  rows: 1, cols: 2, marginTop: 2, marginLeft: 1 };
const mark = (x: number, y: number, item: string | { kind: string; data: string }) =>
  ({ x, y, item, color: 'green' });
const reply = (kind: string, width: number, height: number, data: ReturnType<typeof mark>[]): KitResult => ({
  kind, status: 'ok', engine: 'cspuz', answerKind: 'full', solutions: '1', elapsedMs: 2,
  raw: { board: { height, width, data } },
});
const clue = (cellId: string, value: string) => ({ id: 'a|b', cellId, value, layer: 'problem' as const,
  position: 'center' as const, color: '#000', size: 'large' as const });

it('requires each moved Army Ant rank and each edge exactly once, without guessing stationary ranks', () => {
  const pid = 'armyants', p = createEmptyElements(), sites = solverSlots(grid);
  p.numbers['a|b'] = clue(sites.cell(0, 0), '1');
  expect(solverKitUrl(pid, grid, p)).toMatch(/armyants\/2\/1\/01g$/);
  const end = (data: string) => mark(3, 1, { kind: 'text', data });
  const stroke = mark(2, 1, 'line');
  const solve = (data: ReturnType<typeof mark>[], kind = pid) => solverKitResult(pid, grid, p, reply(kind, 2, 1, data));
  const full = solve([end('1'), stroke]);
  expect(full.status).toBe('solved');
  expect(Object.values(full.answer!.numbers)).toMatchObject([{ cellId: sites.cell(0,1), value: '1' }]);
  const rest = mark(2, 1, 'cross');
  expect(solve([rest]).answer!.numbers).toEqual({});
  for (const data of [[stroke], [end('1')], [stroke,stroke], [end('2'),stroke], [end('0'),stroke],
    [end('1'),end('1'),stroke], [end('1'),rest], [end('1'),{...stroke, x: 0}],
    [stroke,{...end('1'),x:1}], [stroke,mark(3,1,'dot')]]) {
    expect(() => solve(data)).toThrow(InvalidSolverOutput);
  }
  expect(() => solve([end('1'),stroke],'timebomb')).toThrow(InvalidSolverOutput);
  p.numbers['a|b'].value = '?';
  expect(solve([rest])).toMatchObject({ success: false, errorCode: 'manualAnt' });
  expect(solve([end('1'), stroke]).status).toBe('solved');
  const common = solverKitResult(pid, grid, p, { ...reply(pid, 2, 1, [stroke]), solutions: '2+', answerKind: 'common' });
  expect(common.status).toBe('multiple');
  expect(common.partialAnswer!.numbers).toEqual({});
  expect(Object.values(common.partialAnswer!.lines)).toHaveLength(1);
});

it('projects the outside edges of a forest and checks every negative side report', () => {
  const pid = 'litherslink', problem = createEmptyElements(), sites = solverSlots(grid);
  problem.numbers['a|b'] = clue(sites.cell(0, 0), '2');
  expect(solverKitUrl(pid, grid, problem)).toMatch(/lither\/2\/1\/2g$/);
  const data = [0, 2, 4].map(x => mark(x, 1, 'wall'))
    .concat([1, 3].flatMap(x => [mark(x, 0, 'cross'), mark(x, 2, 'cross')]));
  const solve = (r: KitResult) => solverKitResult(pid, grid, problem, r);
  const valid = reply(pid, 2, 1, data);
  const solved = solve(valid);
  expect(solved.success).toBe(true);
  if (!solved.success || !solved.answer) throw Error('Missing answer');
  const lines = Object.values(solved.answer.lines);
  expect(lines.map(l => l.edgeId)).toEqual([0,1,2].map(c => sites.edge('v',0,c)));
  for (const line of lines) expect(line).toMatchObject({ fromType: 'vertex', toType: 'vertex', lineTarget: 'edge' });
  for (const r of [
    { ...valid, kind: 'slither' }, reply(pid, 2, 1, data.slice(0,-1)),
    reply(pid, 2, 1, [...data, data[5]]), reply(pid, 2, 1, [mark(2,1,'line'), ...data.slice(1)]),
    reply(pid, 2, 1, [mark(0,1,'cross'), ...data.slice(1)]),
    reply(pid, 2, 1, [...data.slice(0,-1),mark(5,2,'cross')]),
  ]) expect(() => solve(r)).toThrow(InvalidSolverOutput);
  // Common reports can omit undecided sides.
  expect(solve({ ...reply(pid,2,1,data.slice(0,1)), solutions: '2+', answerKind: 'common' }))
    .toMatchObject({ success: false, status: 'multiple' });
});

it('distinguishes zero bridges from an empty island, keeping givens in the problem', () => {
  const pid = 'keywest', problem = createEmptyElements(), one = { ...grid, cols: 1 };
  const cellId = solverSlots(one).cell(0,0);
  const zero = mark(1,1,{ kind: 'text', data: '0' });
  const solve = (data: ReturnType<typeof mark>[]) =>
    solverKitResult(pid,one,problem,reply(pid,1,1,data));
  expect(solverKitUrl(pid,one,problem)).toMatch(/keywest\/1\/1\/g$/);
  const result = solve([zero]);
  if (!result.success || !result.answer) throw Error('Missing island degree');
  expect(Object.values(result.answer.numbers)).toEqual([expect.objectContaining({ cellId, value: '0', layer: 'answer' })]);
  for (const data of [[], [zero,zero], [mark(0,1,'cross')], [mark(1,1,{kind:'text',data:'5'})]])
    expect(() => solve(data)).toThrow(InvalidSolverOutput);
  problem.numbers['a|b'] = clue(cellId,'0');
  expect(solverKitUrl(pid,one,problem)).toMatch(/keywest\/1\/1\/0$/);
  expect(solve([])).toMatchObject({ success: true, answer: { numbers: {} } });
  expect(() => solve([zero])).toThrow(InvalidSolverOutput);
  problem.numbers['a|b'].value = '?';
  expect(() => solverKitUrl(pid,one,problem)).toThrow(UnsupportedSolverInput);
});

it('counts the off-loop region, and rejects a clue on the loop or missing reports', () => {
  const pid = 'nuriloop', problem = createEmptyElements(), g = { ...grid, rows: 3, cols: 3 };
  const sites = solverSlots(g);
  const set = (cellId: string, value: string) => { problem.numbers['a|b'] = clue(cellId, value); };
  const data = [2,4].flatMap(x => [1,3,5].flatMap(y => [mark(x,y,y === 3 ? 'cross' : 'line'),
    mark(y,x,y === 3 ? 'cross' : 'line')]));
  const solve = (d = data) => solverKitResult(pid,g,problem,reply(pid,3,3,d));
  set(sites.cell(1,1), '?');
  expect(solverKitUrl(pid,g,problem)).toMatch(/nuriloop\/3\/3\/j\.j$/);
  expect(solve().success).toBe(true);
  set(sites.cell(1,1), '1');
  expect(solve().success).toBe(true);
  expect(() => solve(data.slice(1))).toThrow(InvalidSolverOutput);
  set(sites.cell(1,1), '2');
  expect(() => solve()).toThrow(InvalidSolverOutput);
  set(sites.cell(0,0), '?');
  expect(() => solve()).toThrow(InvalidSolverOutput);
  for (const fields of [
    { id: 'not the annotation key' }, { position: 'corner' as const }, { angle: 1 }, { layer: 'answer' as const },
  ]) {
    const invalid = { ...problem, numbers: { 'a|b': { ...clue(sites.cell(1,1), '1'), ...fields } } };
    expect(() => solverKitUrl(pid,g,invalid)).toThrow(UnsupportedSolverInput);
  }
  const missing = 'cell-9999-9999';
  expect(getCellIndexMap(g).has(missing)).toBe(false);
  set(missing, '1');
  expect(() => solverKitUrl(pid,g,problem)).toThrow(UnsupportedSolverInput);
});

it('keeps bridges when printing a count and restores only the answer digit on undo', () => {
  const session = createRuleSession(constraintCatalog.getSchema('keywest')!, true);
  const { store } = session;
  const s = store.getState();
  const b = lattice({ ...s, referenceMode: 'topology' })!;
  const fixed = new Set(Object.values(s.puzzle.problem.numbers).map(n => n.cellId));
  const [a, c] = b.rows.flatMap(row => row.slice(1).map((v,i) => [row[i],v]))
    .find(([u,v]) => !fixed.has(u) && !fixed.has(v))!;
  const count = { size: 'large' as const, color: '#000000', position: 'center' as const };
  s.setActiveLayer('answer');
  const entry = { ...count, cellId: a, value: '0', layer: 'answer' as const };
  expect(s.addNumber({ ...entry, cellId: 'cell-9999-9999' })).toBe('');
  expect(s.addNumber({ ...entry, value: '5' })).toBe('');
  expect(s.addNumber(entry)).toBeTruthy();
  expect(s.addLine({ from: a, to: c, lineTarget: 'cell', fromType: 'cell', toType: 'cell',
    layer: 'answer', color: '#008000', style: 'solid', thickness: 'normal' })).toBeTruthy();
  const before = store.getState().puzzle;
  s.setActiveLayer('problem');
  const printed = s.addNumber({ ...count, layer: 'problem', value: '1', cellId: a });
  expect(printed).toBeTruthy();
  const after = store.getState().puzzle;
  expect(after.answer.lines).toEqual(before.answer.lines);
  expect(Object.keys(after.answer.numbers)).toHaveLength(0);
  expect(after.problem.numbers[printed].cellId).toBe(a);
  s.undo();
  expect(store.getState().puzzle).toEqual(before);
  s.redo();
  expect(store.getState().puzzle).toEqual(after);
  s.setActiveLayer('answer');
  expect(s.addNumber(entry)).toBe('');
  const { session: loaded } = readPresetFile(JSON.parse(writePresetFile(session,'play')));
  expect(loaded.store.getState().puzzle).toEqual(after);
  expect(loaded.store.getState().canUndo()).toBe(false);
});

it('separates shared cell, vertex, edge and annotation names when tracing the current board', () => {
  const schema = constraintCatalog.getSchema('litherslink')!;
  const { store } = createRuleSession(schema, false);
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  const problem = createEmptyElements(), answer = createEmptyElements();
  problem.numbers['a|b'] = clue('a|b', '1');
  const state = store.getState(), topology = state.topology!;
  const edge = topology.edges.get('a|b')!;
  expect(topology.cells.has(edge.id) && topology.vertices.has(edge.id)).toBe(true);
  const stroke = answer.lines['a|b'] = { id: 'a|b', from: edge.startVertex, to: edge.endVertex,
    edgeId: edge.id, fromType: 'vertex', toType: 'vertex', lineTarget: 'edge', style: 'solid',
    thickness: 'normal', color: '#000', layer: 'answer' };
  const check = () => runDataDrivenValidation({problem,answer},state.grid,schema,{},topology,'topology');
  expect(check().errors.map(e => e.failcode)).toEqual(['litherDegree']);
  store.setState({ currentSchemaId: schema.pid, puzzle: {problem,answer} });
  const input = solverBoard(store.getState());
  expect(solverKitUrl('litherslink',input.grid,input.problem)).toContain('lither/2/2/1');
  stroke.to = 'v-0-1';
  expect(check().errors.some(e => e.failcode === 'unavailable')).toBe(true);
});
