import { expect, it } from 'vitest';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { lattice } from '../constraints/helpers/lattice';
import { fillProfile } from '../constraints/inputProfile';
import { runDataDrivenValidation } from '../constraints/validators';
import { createRuleSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';
import { solverKitUrl } from '../solver/sdkInput';
import { vertexClueSlot, vertexSymbol } from '../utils/vertexClueSymbols';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';

const session = (id: string, example = false) => createRuleSession(constraintCatalog.getSchema(id)!, example);
const common = { layer: 'problem' as const, size: 'large' as const, color: '#000000' };
const fill = (cellId: string) => ({ cellId, layer: 'answer' as const, color: '#000000' });
const number = (cellId: string, value: string) => ({ ...common, position: 'center' as const, cellId, value });
const vertex = (cellId: string, value: 0 | 1 | 2) => ({ ...common, pointType: 'vertex' as const, cellId,
  objectKey: vertexClueSlot, rotation: 0, symbolType: vertexSymbol(value) });

it.each(['cave', 'kurotto', 'aquapelago', 'yinyang', 'chainedb', 'tasquare', 'lightshadow', 'tilecity'])('%s protects givens and atomically restores underlying marks', pid => {
  const { store, schema } = session(pid);
  const s = store.getState();
  const cellId = lattice({ ...s, referenceMode: s.useTopology ? 'topology' : 'grid' })!.cell(0, 0)!.id;
  const id = s.addSurface(fill(cellId));
  expect(id).toBeTruthy();
  const clue = fillProfile(schema)!.clue;
  const added = clue === 'dots' ? s.addSymbol({ ...common, cellId, pointType: 'cell', rotation: 0, symbolType: 'circle' })
    : s.addNumber(number(cellId, '1'));
  expect(added).toBeTruthy();
  expect(store.getState().puzzle.answer.surfaces[id]).toBeUndefined();
  expect(s.addSurface(fill(cellId))).toBe('');
  s.undo();
  expect(store.getState().puzzle.answer.surfaces[id].cellId).toBe(cellId);
  s.redo();
  expect(store.getState().puzzle.answer.surfaces[id]).toBeUndefined();
});

it('allows black and white answers over Context numbers and rejects excess or stale clues', () => {
  const { store } = session('context');
  const s = store.getState();
  const cellId = lattice({ ...s, referenceMode: s.useTopology ? 'topology' : 'grid' })!.cell(0, 0)!.id;
  const id = s.addSurface(fill(cellId));
  expect(s.addNumber(number('cell-98-99', '1'))).toBe('');
  expect(s.addNumber(number(cellId, '5'))).toBe('');
  expect(s.addNumber(number(cellId, '0'))).toBeTruthy();
  expect(store.getState().puzzle.answer.surfaces[id].cellId).toBe(cellId);
  const view = solverBoard(store.getState());
  expect(solverKitUrl('context', view.grid, view.problem)).toContain('/0');
});

it('resolves a vertex and the shaded cell of the same spelling in their own scopes', () => {
  const { store, schema } = session('creek');
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  store.setState({ currentSchemaId: schema.pid, puzzle: { problem: createEmptyElements(), answer: createEmptyElements() } });
  const s = store.getState();
  const cell = 'a|b';
  expect(s.addSurface(fill('cell-98-99'))).toBe('');
  const shade = s.addSurface(fill(cell));
  expect(shade).toBeTruthy();
  expect(s.addSymbol(vertex('cell-0-0', 1))).toBe('');
  const id = s.addSymbol(vertex(cell, 1));
  expect(id).toBeTruthy();
  const check = () => runDataDrivenValidation(store.getState().puzzle, s.grid, schema, {}, s.topology, 'topology');
  expect(check().complete).toBe(true);
  const url = () => {
    const view = solverBoard(store.getState());
    return solverKitUrl('creek', view.grid, view.problem);
  };
  const first = url();
  expect(s.addSymbol(vertex(cell, 0))).toBe(id);
  expect(Object.keys(store.getState().puzzle.problem.symbols)).toEqual([id]);
  expect(store.getState().puzzle.answer.surfaces[shade].cellId).toBe(cell);
  expect(check().errors[0]).toMatchObject({ failcode: 'fillVertex', elements: [cell] });
  expect(url()).not.toBe(first);
  s.undo();
  expect(url()).toBe(first);
  expect(check().complete).toBe(true);
  for (const extra of [
    { ...fill(cell), displayMode: 'dot' as const },
    { ...fill('stale-cell'), color: '#A0FFA0' },
    { ...fill('a'), color: 'unexpected' },
    { ...fill('a'), layer: 'problem' as const },
  ]) {
    const invalid = structuredClone(store.getState().puzzle);
    invalid.answer.surfaces.extra = { ...extra, id: 'extra' };
    const result = runDataDrivenValidation(invalid, s.grid, schema, {}, s.topology, 'topology');
    expect(result.errors[0]?.failcode).toBe('unavailable');
  }
  const removed = structuredClone(store.getState().puzzle);
  removed.problem.symbols[id].cellId = 'vertex-9-9';
  expect(runDataDrivenValidation(removed, s.grid, schema, {}, s.topology, 'topology').errors[0].failcode).toBe('unavailable');
});

it.each([
  ['cave', '2', '2i', 'g2h'], ['dominion', 'B', '2i', 'g2h'], ['lightshadow', '1', '2i', 'g2h'],
])('maps %s by current position regardless of key spelling, map order or an earlier board', (pid, value, first, moved) => {
  const view = (swap: boolean) => {
    const copy = structuredClone(fixture);
    const topology = copy.topologySettings.topology;
    const rename = (id: string) => new Map([['a|b', swap ? 'cell-0-0' : 'a|b'],
      ['cell-0-0', swap ? 'a|b' : 'cell-0-0'], ['A', ' opaque '], ['a', 'β']]).get(id)!;
    for (const row of topology.cells.reverse()) {
      const cell = row[1] as { id: string; adjacentCells: string[] };
      row[0] = cell.id = rename(cell.id);
      cell.adjacentCells = cell.adjacentCells.map(rename);
    }
    for (const row of [...topology.edges, ...topology.vertices]) {
      const target = row[1] as { adjacentCells: string[] };
      target.adjacentCells = target.adjacentCells.map(rename);
    }
    const { store, schema } = session(pid);
    expect(store.getState().importPuzzle(JSON.stringify(copy))).toBe(true);
    store.setState({ currentSchemaId: schema.pid, puzzle: { problem: createEmptyElements(), answer: createEmptyElements() } });
    expect(store.getState().addNumber(number('a|b', value))).toBeTruthy();
    expect(store.getState().addNumber(number('cell-98-99', value))).toBe('');
    return solverBoard(store.getState());
  };
  const urls = [false, true, false].map(swap => {
    const input = view(swap);
    return solverKitUrl(pid, input.grid, input.problem).split('/').at(-1);
  });
  expect(urls).toEqual([first, moved, first]);
});

it.each([['starbattle', 1], ['isowatari', 3]] as const)('round trips the %s quota through undo and the solver projection', (pid, initial) => {
  const { store } = session(pid, true);
  const s = store.getState();
  const request = () => {
    const view = solverBoard(store.getState());
    return solverKitUrl(pid, view.grid, view.problem);
  };
  expect(request()).toContain('/5/5/' + initial + '/');
  expect(s.setRuleCount('lineStars', 2)).toBe(false);
  expect(s.setClusterSize(0)).toBe(false);
  expect(s.setClusterSize(26)).toBe(false);
  expect(s.setClusterSize(2)).toBe(true);
  expect(request()).toContain('/5/5/2/');
  s.undo();
  expect(request()).toContain('/5/5/' + initial + '/');
  s.redo();
  expect(request()).toContain('/5/5/2/');
  s.setActiveLayer('answer');
  expect(s.setClusterSize(1)).toBe(false);
});

it('keeps opposite counts in the file, prevents contradictory edits and sends one total per line', () => {
  const { store } = session('snake');
  const s = store.getState();
  const encode = () => {
    const { grid, problem } = solverBoard(store.getState());
    return solverKitUrl('snake', grid, problem);
  };
  expect(s.setOutsideClue('row', 1, '2', 'right')).toBe(true);
  const request = encode();
  expect(s.setOutsideClue('row', 1, '3', 'left')).toBe(false);
  expect(s.setOutsideClue('row', 1, '2', 'left')).toBe(true);
  expect(Object.values(store.getState().puzzle.problem.rowClues!)).toHaveLength(2);
  expect(encode()).toBe(request);
  s.undo();
  expect(Object.values(store.getState().puzzle.problem.rowClues!)).toMatchObject([{ side: 'right', row: 1, values: [2] }]);
  expect(s.setOutsideClue('row', 1, '', 'right')).toBe(true);
  expect(encode()).not.toBe(request);
});

it.each([['tents', 'treePine'], ['snake', 'circle'], ['isowatari', 'circle-filled']])(
  'adding a %s symbol targets only the live cell and restores the covered mark on undo', (pid, symbolType) => {
    const { store, schema } = session(pid);
    expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
    store.setState({ currentSchemaId: schema.pid, puzzle: { problem: createEmptyElements(), answer: createEmptyElements() } });
    const s = store.getState();
    const cellId = 'a|b';
    const mark = s.addSurface(fill(cellId));
    const commonMark = { ...common, cellId, symbolType, rotation: 0 };
    expect(s.addSymbol({ ...commonMark, pointType: 'vertex' })).toBe('');
    expect(s.addSymbol({ ...commonMark, cellId: 'cell-98-99', pointType: 'cell' })).toBe('');
    const id = s.addSymbol({ ...commonMark, pointType: 'cell' });
    expect(id).toBeTruthy();
    expect(s.addSurface(fill(cellId))).toBe('');
    expect(store.getState().puzzle.answer.surfaces[mark]).toBeUndefined();
    s.undo();
    expect(store.getState().puzzle.answer.surfaces[mark].cellId).toBe(cellId);
    s.redo();
    expect(store.getState().puzzle.problem.symbols[id].cellId).toBe(cellId);
    const { grid, problem } = solverBoard(store.getState());
    expect(solverKitUrl(pid, grid, problem)).toContain('/2/2/');
  });

it('preserves ordered stream runs, the leading side, and opaque clue keys through edits and undo', () => {
  const { store } = session('cts', true);
  const state = store.getState();
  const view = solverBoard(state);
  expect(solverKitUrl('cts', view.grid, view.problem)).toMatch(/cts\/7\/7\/1i012g\.1h212g5i111g6i10h41h111g7i111g6i1i$/);
  const before = state.puzzle.problem;
  const key = Object.keys(before.colClues!).find(k => before.colClues![k].col === 1)!;
  expect(before.colClues![key]).toMatchObject({ text: '2,1,*', values: [] });
  for (const invalid of ['0', '1,0', '4,*,4', '?1', '1,,2', '01', '*,*,*,*,*', '*,', 'e3', '1、 、2', '1,  ,  2']) {
    expect(state.setOutsideClue('col', 1, invalid)).toBe(false);
  }
  expect(state.setOutsideClue('col', 1, '?', 'bottom')).toBe(false);
  expect(state.setOutsideClue('row', 7, '*')).toBe(false);
  expect(state.setOutsideClue('row', 0, '*', 'top')).toBe(false);
  expect(state.setOutsideClue('col', 1, '２、 ＊ ？')).toBe(true);
  const after = store.getState().puzzle.problem;
  expect(after.colClues![key]).toMatchObject({ text: '2,*,?', values: [] });
  expect(after.rowClues).toEqual(before.rowClues);
  state.undo();
  expect(store.getState().puzzle.problem).toEqual(before);
  state.redo();
  expect(store.getState().puzzle.problem).toEqual(after);
  expect(state.setOutsideClue('col', 1, '')).toBe(true);
  expect(store.getState().puzzle.problem.colClues![key]).toBeUndefined();
  for (const pid of ['coral','nonogram']) {
    expect(session(pid).store.getState().setOutsideClue('row', 0, '*')).toBe(false);
  }
  const invalid = structuredClone(view.problem);
  const printed = Object.values(invalid.colClues!)[0];
  invalid.colClues!['looks-like-a-cell'] = { ...printed };
  expect(() => solverKitUrl('cts', view.grid, invalid)).toThrow();
  delete invalid.colClues!['looks-like-a-cell'];
  printed.values = [1];
  expect(() => solverKitUrl('cts', view.grid, invalid)).toThrow();
});

it('checks the order of observed black runs and allows an empty line only for a star or missing clue', () => {
  const { store, schema } = session('cts');
  const s = store.getState();
  const b = lattice({ ...s, referenceMode: s.useTopology ? 'topology' : 'grid' })!;
  const set = (row: number, text: string) => expect(s.setOutsideClue('row', row, text)).toBe(true);
  const check = () => runDataDrivenValidation(store.getState().puzzle, s.grid, schema, {}, s.topology,
    s.useTopology ? 'topology' : 'grid');
  for (const [row, col] of [[0,0],[0,1],[0,3],[1,1],[1,2],[1,3]]) {
    expect(s.addSurface(fill(b.cell(row, col)!.id))).toBeTruthy();
  }
  set(0, '2,*,?');
  set(1, '3');
  set(2, '*');
  expect(check().complete).toBe(true);
  set(0, '1,*,2');
  expect(check().errors.map(e => e.failcode)).toContain('fillStreams');
  set(0, '2,1');
  set(2, '?');
  expect(check().errors.map(e => e.failcode)).toContain('fillStreams');
  set(2, '');
  expect(check().complete).toBe(true);
});

it('keeps explicit zero outside Coral distinct from a missing clue', () => {
  const { store, schema } = session('coral');
  const s = store.getState();
  expect(s.setOutsideClue('row', 0, '?')).toBe(false);
  expect(s.setOutsideClue('row', 0, '0')).toBe(true);
  const view = solverBoard(store.getState());
  expect(() => solverKitUrl('coral', view.grid, view.problem)).toThrow();
  const check = () => runDataDrivenValidation(store.getState().puzzle, s.grid, schema, {}, s.topology,
    s.useTopology ? 'topology' : 'grid');
  const id = lattice({ ...s, referenceMode: s.useTopology ? 'topology' : 'grid' })!.cell(0,0)!.id;
  expect(s.addSurface(fill(id))).toBeTruthy();
  expect(check().errors.some(e => e.failcode === 'fillLooseRuns')).toBe(true);
  expect(s.setOutsideClue('row', 0, '')).toBe(true);
  expect(check().complete).toBe(true);
});

it('keeps the same-spelling contact points and answer distinct through projection and history', () => {
  const { store, schema } = session('tetrochaink');
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  store.setState({ currentSchemaId: schema.pid, puzzle: { problem: createEmptyElements(), answer: createEmptyElements() } });
  const s = store.getState();
  const mark = { ...common, cellId: 'a', rotation: 0, symbolType: 'circle-filled' };
  const shaded = s.addSurface(fill('a'));
  const dot = s.addSymbol({ ...mark, pointType: 'cell' });
  const middle = s.addSymbol({ ...mark, pointType: 'vertex' });
  expect(shaded && dot && middle).toBeTruthy();
  expect(dot).not.toBe(middle);
  const before = solverBoard(store.getState());
  const url = solverKitUrl(schema.pid, before.grid, before.problem);
  expect(before.problem.symbols[dot].pointType).toBe('cell');
  expect(before.problem.symbols[middle].pointType).toBe('vertex');
  expect(s.addSymbol({ ...mark, pointType: 'edge' })).toBe('');
  expect(s.addSymbol({ ...mark, pointType: 'vertex', cellId: 'a|b' })).toBe('');
  expect(s.addSymbol({ ...mark, pointType: 'cell', symbolType: 'circle-gray' })).toBe('');
  expect(s.addSymbol({ ...mark, pointType: 'vertex', symbolType: 'circle-gray' })).toBe(middle);
  expect(before.matches(store.getState())).toBe(false);
  const after = solverBoard(store.getState());
  expect(solverKitUrl(schema.pid, after.grid, after.problem)).not.toBe(url);
  expect(store.getState().puzzle.problem.symbols[dot].symbolType).toBe('circle-filled');
  expect(store.getState().puzzle.answer.surfaces[shaded].cellId).toBe('a');
  s.undo();
  expect(store.getState().puzzle.problem.symbols[middle].symbolType).toBe('circle-filled');
  s.redo();
  expect(store.getState().puzzle.problem.symbols[middle].symbolType).toBe('circle-gray');
});

it('moves a Guide Arrow star and restores the underlying answer in a single undo', () => {
  const { store } = session('guidearrow', true);
  const s = store.getState();
  const marks = Object.values(s.puzzle.problem.symbols);
  const goal = marks.find(m => m.symbolType === 'text-clue:★')!;
  const b = lattice({ ...s, referenceMode: s.useTopology ? 'topology' : 'grid' })!;
  const target = [...b.cells.keys()].find(key => !marks.some(m => m.cellId === key))!;
  const shade = s.addSurface(fill(target));
  expect(shade).toBeTruthy();
  const place = (cellId: string) => s.addSymbol({ ...common, cellId, pointType: 'cell', rotation: 0, symbolType: 'text-clue:★' });
  expect(place('retired')).toBe('');
  expect(place(target)).toBe(goal.id);
  expect(store.getState().puzzle.answer.surfaces[shade]).toBeUndefined();
  expect(s.addSurface(fill(target))).toBe('');
  s.undo();
  expect(store.getState().puzzle.problem.symbols[goal.id]).toEqual(goal);
  expect(store.getState().puzzle.answer.surfaces[shade].cellId).toBe(target);
  s.redo();
  expect(store.getState().puzzle.problem.symbols[goal.id].cellId).toBe(target);
});

it.each(['tetrochain', 'yajikazu'])('%s preserves an arrow record and applies the correct shading policy', pid => {
  const { store } = session(pid);
  const s = store.getState();
  const id = lattice({ ...s, referenceMode: s.useTopology ? 'topology' : 'grid' })!.cell(0, 0)!.id;
  const shade = s.addSurface(fill(id));
  expect(shade).toBeTruthy();
  expect(s.addNumber(number(id, '1'))).toBe('');
  expect(s.addNumber({ ...number(id, '1'), direction: 2, angle: 60 })).toBe('');
  expect(s.addNumber({ ...number(id, '256'), direction: 2 })).toBe('');
  const label = s.addNumber({ ...number(id, '?'), direction: 0 });
  expect(label).toBeTruthy();
  expect(Boolean(store.getState().puzzle.answer.surfaces[shade])).toBe(pid === 'yajikazu');
  const snapshot = solverBoard(store.getState());
  s.updateNumber(label, '0');
  expect(store.getState().puzzle.problem.numbers[label].value).toBe('?');
  s.updateNumber(label, '0', { direction: 3 });
  expect(snapshot.matches(store.getState())).toBe(false);
  const n = () => store.getState().puzzle.problem.numbers[label];
  expect(n()).toMatchObject({ value: '0', direction: 3, cellId: id });
  s.updateNumber(label, '20', { direction: 0 });
  expect(n().value).toBe('0');
  s.undo();
  expect(n()).toMatchObject({ value: '?', direction: 0 });
  s.undo();
  expect(n()).toBeUndefined();
  expect(store.getState().puzzle.answer.surfaces[shade].cellId).toBe(id);
});
