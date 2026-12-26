import { expect, it } from 'vitest';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { blocked, circles, crosses, perimeterBoard, product, question, sequence, squares, stones, valueBoard, visible } from '../../e2e/fixtures/value-boards';
import { lattice } from '../constraints/helpers/lattice';
import { inputDomain } from '../constraints/helpers/numberDomain';
import { createEmptyElements } from '../store/slices/elements/state';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';

const digit = { layer: 'answer', position: 'center', color: '#1155aa', size: 'large' } as const;
const load = (pack: unknown) => readRuleRuntime(pack, puzzleKitHost);
function open(pack: ReturnType<typeof valueBoard>) {
  const runtime = load(pack);
  const [program] = runtime.programs;
  expect(program.board?.sample).toEqual(pack.records[0].boardSample);
  const session = createProgramSession(program, 'A different label', true);
  const { store } = session;
  const view = solverBoard(store.getState(), program);
  const board = prepareRuleBoard(program, view.grid, view.problem);
  const cells = lattice({ ...store.getState(), referenceMode: 'topology' })!.rows.flat();
  const place = (slot: number, value: string) => store.getState().addNumber({ ...digit, value, cellId: cells[slot] });
  const restore = (value: number[]) => view.result(board.result({ status: 'unique', facts: { value } })).answer!;
  const request = (op: 'judge' | 'check' = 'check') => programRequest(program, store.getState(), op);
  return { runtime, session, store, place, restore, request, cells };
}

for (const { pack, check, solved, placed } of [
  { pack: question(), check: [1, null, null, 1], solved: [1, 2, 0, 1], placed: ['2'] },
  { pack: visible(), check: [1, null, null, 1], solved: [1, 0, 23, 1], placed: ['0'] },
  { pack: product(), check: [null, null, null, null], solved: [1, 2, 2, 1], placed: ['1', '2', '2', '1'] },
  { pack: crosses(), check: [0, 0, 0, null], solved: [0, 0, 0, 4], placed: ['4'] },
  { pack: blocked(), check: [6, null, null, null], solved: [6, 3, 3, 3], placed: ['3', '3', '3'] },
  { pack: stones(), check: [null, 0, 0, 0], solved: [1, 0, 0, 0], placed: ['1'] },
  { pack: circles(), check: [5, null, 0, 5], solved: [5, 10, 0, 5], placed: ['10'] },
  { pack: squares(), check: [1, null, 0, 0], solved: [1, 1, 0, 0], placed: ['1'] },
  { pack: sequence(), check: [1, 2, 0, null], solved: [1, 2, 0, 3], placed: ['3'] },
]) {
  it('restores player numbers and preserves hints in ' + pack.records[0].solver.constraints.at(-1)!.operator, () => {
    const { store, request, restore, runtime, session } = open(pack);
    expect(request().state.value).toEqual(check);
    const answer = restore(solved);
    expect(Object.values(answer.numbers).map(n => n.value)).toEqual(placed);
    store.setState({ puzzle: { ...store.getState().puzzle, answer } });
    expect(request('judge').state.value).toEqual(solved);
    const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
    const { session: again } = readBoardFile(saved, runtime, true);
    expect(programRequest(again.program, again.store.getState(), 'judge')).toEqual(request('judge'));
    expect(request().puzzle).toEqual(pack.records[0].boardSample);
  });
}

it('distinguishes a fixed digit, a required number and an optional blank', () => {
  const { store, request, place, cells, restore } = open(question());
  expect(place(0, '1')).toBe('');
  expect(place(1, '0')).toBe('');
  expect(place(1, '5')).toBe('');
  const id = place(1, '2');
  expect(id).toBeTruthy();
  expect(request().state.value).toEqual([1, 2, null, 1]);
  expect(request('judge').state.value).toEqual([1, 2, 0, 1]);
  for (const value of [[0, 2, 0, 1], [1, 0, 0, 1], [1, 5, 0, 1]]) expect(() => restore(value)).toThrow();
  store.getState().addNumber({ ...digit, layer: 'problem', cellId: cells[1], value: '3' });
  expect(request().state.value).toEqual([1, 3, null, 1]);
  expect(Object.keys(store.getState().puzzle.answer.numbers)).toEqual([]);
  store.getState().undo();
  expect(request().puzzle.cells).toEqual([1, 'question', null, 1]);
  expect(store.getState().puzzle.answer.numbers[id].cellId).toBe(cells[1]);
  store.getState().redo();
  expect(request().puzzle.cells).toEqual([1, 3, null, 1]);
});

it('reserves the wire value 23 for a blank without losing the printed digit 23', () => {
  const cells = ['question', ...Array(23).fill(null)];
  const { place, request, restore } = open(valueBoard(['number-zero', 'question'], 'number_islands::Kind::View', cells, 24));
  expect(place(0, '24')).toBe('');
  expect(place(0, '23')).toBeTruthy();
  expect(request().state.value).toEqual([24, ...Array(23).fill(null)]);
  const value = [24, ...Array(23).fill(23)];
  expect(request('judge').state.value).toEqual(value);
  expect(Object.values(restore(value).numbers).map(n => n.value)).toEqual(['23']);
  for (const n of [23, 25]) expect(() => restore([n, ...value.slice(1)])).toThrow();
  const fixed = open(valueBoard(['number-zero', 'question'], 'number_islands::Kind::View', [23, ...cells.slice(1)], 24));
  expect(fixed.request('judge').state.value).toEqual(value);
  expect(Object.keys(fixed.restore(value).numbers)).toHaveLength(0);
});

it('recomputes the sequence range after removing and restoring an excluded cell', () => {
  const { store, place, cells, restore } = open(sequence());
  const max = () => inputDomain(store.getState(), 'answer', cells[3])!.max;
  expect(max()).toBe(3);
  expect(place(2, '1')).toBe('');
  expect(place(3, '4')).toBe('');
  expect(() => restore([1, 2, 1, 3])).toThrow();
  const [mark] = Object.values(store.getState().puzzle.problem.symbols);
  store.getState().removeSymbol(mark.id);
  expect(max()).toBe(4);
  store.getState().undo();
  expect(max()).toBe(3);
  store.getState().redo();
  expect(place(2, '4')).toBeTruthy();
});

it('keeps a room clue independent when it shares a cell with the answer', () => {
  const { place, store, cells, request } = open(valueBoard(['region', 'number'], 'number_islands::Kind::Toichika',
    ['room:1', null, null, null, null, null], 3, [0, 0, 0, 0, 0, 0, 0]));
  const entry = place(0, '1');
  expect(entry).toBeTruthy();
  const clue = Object.values(store.getState().puzzle.problem.numbers)[0];
  store.getState().removeNumber(clue.id);
  expect(request().puzzle.cells[0]).toBeNull();
  expect(request().state.value![0]).toBe(1);
  expect(store.getState().addNumber({ ...digit, cellId: cells[0], layer: 'problem', value: '1' })).toBeTruthy();
  expect(request().puzzle.cells[0]).toBe('room:1');
  expect(store.getState().puzzle.answer.numbers[entry].cellId).toBe(cells[0]);
  expect(place(1, '2')).toBe('');
});

it('keeps a printed gray background independent of a given and a player number', () => {
  const { place, store, cells, request } = open(valueBoard(['region', 'gray', 'number'], 'number_islands::Kind::Twin',
    ['gray', null, null, null], 2, [0, 0, 0, 0]));
  const id = place(0, '4');
  expect(id).toBeTruthy();
  expect(request().puzzle.cells[0]).toBe('gray');
  expect(request().state.value![0]).toBe(4);
  const given = store.getState().addNumber({ ...digit, layer: 'problem', cellId: cells[0], value: '4' });
  expect(given).toBeTruthy();
  expect(request().puzzle.cells[0]).toBe('gray:4');
  expect(place(0, '4')).toBe('');
  store.getState().undo();
  expect(request().puzzle.cells[0]).toBe('gray');
  expect(store.getState().puzzle.answer.numbers[id].cellId).toBe(cells[0]);
  store.getState().redo();
  expect(Object.keys(store.getState().puzzle.answer.numbers)).toEqual([]);
});

it('keeps sum cells, crosses and explicit exclusions out of the answer', () => {
  const { place, restore } = open(crosses());
  expect(place(0, '4')).toBe('');
  expect(() => restore([4, 0, 0, 0])).toThrow();
  const walls = open(valueBoard(['sum', 'wall', 'question'], 'number_islands::Kind::Sananko',
    ['question', 0, 'wall', null]));
  expect(walls.request().state.value).toEqual([0, 0, 0, null]);
  for (const i of [0, 1, 2]) expect(walls.place(i, '1')).toBe('');
  expect(() => walls.restore([1, 0, 0, 1])).toThrow();
  expect(walls.place(3, '4')).toBe('');
});

it('rejects unknown tools, prefixes, malformed digits and clues outside the live domain', () => {
  for (const token of [2, 'room:1', 'product:02', 'product:1000000', 'product:1 ', 'product:0', 'product:']) {
    const pack = product();
    pack.records[0].boardSample.cells[0] = token;
    expect(load(pack).programs[0].board).toBeUndefined();
  }
  for (const packed of [
    valueBoard(['number', 'unused'], 'jadium::Jadium', [4, 'unused', null, null]),
    valueBoard(['number', 'question'], 'number_islands::Kind::Sukoro', [1, null, null, null]),
    valueBoard(['tetro-count', 'question'], 'number_islands::Kind::Sukoro', [0, null, null, null]),
    valueBoard(['number-zero', 'question'], 'number_islands::Kind::View', [3, null, null, null]),
    valueBoard(['region', 'number'], 'number_islands::Kind::Toichika', ['room:2', null, null], 3, [0, 0]),
  ]) expect(load(packed).programs[0].board).toBeUndefined();
});

it('binds a hint and an answer to the current cell even if an annotation key is another cell ID', () => {
  const { session: { program, store } } = open(question());
  function project(json: string, target: string) {
    expect(store.getState().importPuzzle(json)).toBe(true);
    const { grid, topology, useTopology } = store.getState();
    const problem = createEmptyElements(), answer = createEmptyElements();
    const read = () => programRequest(program, { grid, topology, useTopology, currentSchemaId: null,
      puzzle: { problem, answer } }, 'check');
    problem.numbers.A = { ...digit, id: 'A', layer: 'problem', cellId: target, value: '?' };
    answer.numbers.A = { ...digit, id: 'A', cellId: target, value: '2' };
    const valid = read();
    answer.numbers.B = { ...answer.numbers.A, id: 'B' };
    expect(read).toThrow();
    delete answer.numbers.B;
    for (const cellId of ['cell-92-99', target + ' ', 'missing']) {
      answer.numbers.A.cellId = cellId;
      expect(read).toThrow();
      answer.numbers.A.cellId = target;
      problem.numbers.A.cellId = cellId;
      expect(read).toThrow();
      problem.numbers.A.cellId = target;
    }
    problem.numbers.A.value = '2';
    expect(read).toThrow();
    return [valid.puzzle.cells, valid.state.value];
  }
  const file = JSON.stringify(opaque);
  const initial = project(file, 'a|b');
  expect(initial).toEqual([['question', null, null, null], [2, null, null, null]]);
  expect(project(file.replaceAll('"a|b"', '" new "'), ' new ')).toEqual(initial);
  expect(project(file.replaceAll('"a|b"', '"retired"').replaceAll('"A"', '"a|b"'), 'a|b'))
    .toEqual([[null, null, 'question', null], [null, null, 2, null]]);
});

it('separates four sides and enforces the vocabulary of the current square board', () => {
  const towers = open(perimeterBoard(false));
  expect(towers.request().puzzle.outside).toEqual([2, 1, 1, 2, 1, 2, 2, 1]);
  expect(towers.place(0, '1')).toBe('');
  expect(towers.place(1, '3')).toBe('');
  expect(towers.place(1, '2')).toBeTruthy();
  const board = towers.store.getState();
  expect(board.setOutsideClue('col', 0, '0', 'bottom')).toBe(false);
  expect(board.setOutsideClue('row', 1, '1', 'right')).toBe(true);
  expect(towers.request().puzzle.outside).toEqual([2, 1, 1, 1, 1, 2, 2, 1]);
  board.undo();
  expect(towers.request().puzzle.outside).toEqual([2, 1, 1, 2, 1, 2, 2, 1]);
  board.redo();
  expect(towers.request().puzzle.outside![3]).toBe(1);
  const matching = open(perimeterBoard(true));
  expect(matching.request().puzzle.outside).toEqual([0, null, 0, null, 0, null, 0, null]);
  expect(matching.store.getState().setOutsideClue('col', 0, '1', 'bottom')).toBe(false);
  expect(matching.place(0, '2')).toBe('');
  expect(matching.place(0, '1')).toBeTruthy();
  expect(matching.request().state.value).toEqual([1, null, null, null]);
  expect(matching.session.plan.bounds.squareSides).toContain(4);
  expect(matching.session.plan.bounds.squareSides).not.toContain(5);
  for (const [w, h] of [[3, 3], [4, 2]]) {
    const example = perimeterBoard(true);
    Object.assign(example.records[0].boardSample, { h, w, cells: Array(h * w).fill(null), outside: Array(2 * (h + w)).fill(null) });
    expect(load(example).programs[0].board).toBeUndefined();
  }
});

it('allows a multi-digit room sequence that starts above the area of the board', () => {
  const sample = valueBoard(['bound-number', 'region'], 'number_rooms::Numbers::Renban',
    [996, 997, 998, null], 2, [0, 0, 0, 0]);
  const { place, request } = open(sample);
  expect(place(3, '1000')).toBe('');
  expect(place(3, '999')).toBeTruthy();
  expect(request('judge').state.value).toEqual([996, 997, 998, 999]);
});

it('preserves both kinds of square and rejects entry into an inactive site', () => {
  const { cells, store, place, request, restore } = open(squares());
  expect(request().puzzle.cells).toEqual([1, 'some-number', 'no-number', 'unused']);
  for (const slot of [0, 2, 3]) expect(place(slot, '1')).toBe('');
  expect(place(1, '4')).toBe('');
  const id = place(1, '1');
  expect(id).toBeTruthy();
  for (const invalid of [[1, 0, 0, 0], [1, 1, 1, 0], [1, 4, 0, 0], [1, 1, 0, 1]])
    expect(() => restore(invalid)).toThrow();
  const state = store.getState();
  const mark = Object.values(state.puzzle.problem.symbols).find(s => s.cellId === cells[2])!;
  expect(state.addSymbol({ ...mark, cellId: cells[1], pointType: 'vertex' })).toBe('');
  expect(state.addSymbol({ ...mark, cellId: cells[1], rotation: 90 })).toBe('');
  expect(state.addSymbol({ ...mark, cellId: cells[1] })).toBeTruthy();
  expect(request().state.value).toEqual([1, 0, 0, 0]);
  expect(store.getState().puzzle.answer.numbers[id]).toBeUndefined();
  state.undo();
  expect(request().puzzle.cells[1]).toBe('some-number');
  expect(store.getState().puzzle.answer.numbers[id].cellId).toBe(cells[1]);
  state.redo();
  expect(place(1, '1')).toBe('');
});

it('updates pickup ranges and atomically restores a removed stone and its affected entries', () => {
  const { cells, store, place, request, restore } = open(stones(['stone', 'stone', null, 'stone']));
  expect(place(2, '1')).toBe('');
  expect(place(1, '4')).toBe('');
  for (const invalid of [[1, 2, 0, 4], [1, 0, 0, 3], [1, 2, 3, 3]]) expect(() => restore(invalid)).toThrow();
  const ids = [place(0, '2'), place(1, '1'), place(3, '3')];
  expect(ids.every(Boolean)).toBe(true);
  const state = store.getState();
  const mark = Object.values(state.puzzle.problem.symbols).find(s => s.cellId === cells[0])!;
  expect(state.addSymbol({ ...mark, cellId: 'cell-99-99' })).toBe('');
  expect(state.addSymbol({ ...mark, cellId: cells[2], symbolType: 'circle' })).toBe('');
  expect(inputDomain(state, 'answer', 'cell-99-99')!.max).toBe(0);
  const limit = () => inputDomain(store.getState(), 'answer', cells[1])!.max;
  expect(limit()).toBe(3);
  state.removeSymbol(mark.id);
  expect(limit()).toBe(2);
  expect(request().state.value).toEqual([0, 1, 0, null]);
  expect(place(0, '1')).toBe('');
  state.undo();
  expect(limit()).toBe(3);
  expect(request().state.value).toEqual([2, 1, 0, 3]);
  expect(store.getState().puzzle.problem.symbols[mark.id]).toEqual(mark);
  for (const id of ids) expect(store.getState().puzzle.answer.numbers[id].id).toBe(id);
  state.redo();
  expect(limit()).toBe(2);
});

it('restricts digits to open circles and distinguishes an unnumbered circle from a printed value', () => {
  const { cells, store, place, request, restore } = open(circles());
  expect(place(0, '5')).toBe('');
  expect(place(2, '1')).toBe('');
  expect(place(1, '1000')).toBe('');
  expect(() => restore([5, 0, 0, 5])).toThrow();
  expect(() => restore([5, 10, 10, 5])).toThrow();
  const id = place(1, '10');
  expect(id).toBeTruthy();
  const before = store.getState();
  expect(before.addNumber({ ...digit, layer: 'problem', cellId: cells[1], value: '10' })).toBeTruthy();
  expect(request().puzzle.cells[1]).toBe(10);
  expect(Object.keys(store.getState().puzzle.answer.numbers)).toHaveLength(0);
  before.undo();
  expect(request().puzzle.cells[1]).toBe('circle');
  expect(store.getState().puzzle.answer.numbers[id].value).toBe('10');
});
