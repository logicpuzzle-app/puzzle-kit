import { expect, it } from 'vitest';
import { around, pathBoard, pearls, regions, rings } from '../../e2e/fixtures/path-boards';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { lattice } from '../constraints/helpers/lattice';
import { boardForRelation } from '../rule-kit/boardPlan';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';
import { resolveEdgeClue } from '../utils/pointResolver';

const cross = { layer: 'answer', pointType: 'edge', symbolType: 'cross', rotation: 0, color: '#1155aa', size: 'medium' } as const;
const digit = { layer: 'problem', position: 'center', color: '#000000', size: 'large' } as const;
const mark = { layer: 'problem', pointType: 'cell', color: '#000000', size: 'large', rotation: 0 } as const;

function setup(file: ReturnType<typeof pathBoard>) {
  const runtime = readRuleRuntime(file, puzzleKitHost);
  const [program] = runtime.programs;
  const session = createProgramSession(program, 'Path', true);
  const { store } = session;
  const state = store.getState();
  const check = () => programRequest(program, store.getState(), 'check');
  const view = solverBoard(state, program);
  const { result } = prepareRuleBoard(program, view.grid, view.problem);
  const answer = (values: number[]) => view.result(result({ status: 'unique',
    facts: { [file.records[0].player.layers[0]]: values } })).answer!;
  function roundTrip() {
    const saved = writeBoardFile(session, 'play', runtime);
    const copy = readBoardFile(JSON.parse(saved), runtime, true).session;
    expect(programRequest(copy.program, copy.store.getState(), 'check')).toEqual(check());
  }
  expect(check().puzzle).toEqual(file.records[0].boardSample);
  return { state, store, check, answer, roundTrip, program };
}

it.each([
  [around, [1, 1, 0, 0, 1, 1, 1, 0, 1, 1, 0, 1]],
  [pearls, [1, 0, 0, 1]],
  [rings, [1, 1, 1, 1]],
  [regions, [0, 0, 1, 1]],
] as const)('round trips each answer edge on the matching board', (file, values) => {
  const { state, check, answer, roundTrip, program } = setup(file);
  const { constraints } = program;
  const [layer] = file.records[0].player.layers;
  const restored = answer([...values]);
  for (const line of Object.values(restored.lines)) expect(state.addLine(line)).toBeTruthy();
  for (const symbol of Object.values(restored.symbols)) expect(state.addSymbol(symbol)).toBeTruthy();
  expect(check().state).toEqual({ [layer]: values });
  roundTrip();
  expect(() => answer(values.slice(1))).toThrow();
  expect(boardForRelation([...constraints].reverse(), check().puzzle)?.sample).toEqual(check().puzzle);
  expect(boardForRelation(constraints.filter(c => c.type !== 'tool'))).toBeUndefined();
  expect(boardForRelation(constraints.map(c => c.type === 'output' ? { ...c, layer: 'shade' } : c))).toBeUndefined();
  expect(boardForRelation(constraints, check().puzzle, 'hex')).toBeUndefined();
});

it('replaces one frame edge or cross, including the reversed stroke, in one undo', () => {
  const { state, check, answer, roundTrip } = setup(around);
  const [line] = Object.values(answer([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).lines);
  const edge = state.topology!.edges.get(line.edgeId!)!;
  expect(edge.isBoundary).toBe(true);
  const put = () => state.addLine({ ...line, from: line.to, to: line.from });
  const read = () => {
    const { state: result } = check();
    if (!('vertexLine' in result)) throw Error('No vertex output');
    return result.vertexLine[0];
  };
  expect(put()).toBeTruthy();
  expect(read()).toBe(1);
  expect(state.addSymbol({ ...cross, cellId: edge.id })).toBeTruthy();
  expect(read()).toBe(0);
  state.undo();
  expect(read()).toBe(1);
  state.redo();
  expect(read()).toBe(0);
  roundTrip();
  expect(put()).toBeTruthy();
  expect(read()).toBe(1);
  expect(state.addSymbol({ ...cross, cellId: edge.id + ' ' })).toBe('');
  expect(state.addLine({ ...line, edgeId: 'missing' })).toBe('');
  expect(state.addLine({ ...line, toType: 'cell' })).toBe('');
});

it('keeps a given border out of the answer and undoes the removal of the covered mark', () => {
  const { state, check, store, answer, roundTrip } = setup(regions);
  const [given] = Object.values(state.puzzle.problem.lines);
  expect(state.addLine({ ...given, layer: 'answer' })).toBe('');
  expect(state.addSymbol({ ...cross, cellId: given.edgeId! })).toBe('');
  const [other] = Object.values(answer([1, 0, 1, 1]).lines);
  expect(state.addSymbol({ ...cross, cellId: other.edgeId! })).toBeTruthy();
  expect(check().state).toEqual({ border: [0, null, 1, 1] });
  expect(state.addLine({ ...other, layer: 'problem', color: '#000000' })).toBeTruthy();
  expect(check().state).toEqual({ border: [1, null, 1, 1] });
  expect(Object.values(store.getState().puzzle.answer.symbols)).toHaveLength(0);
  state.undo();
  expect(check().state).toEqual({ border: [0, null, 1, 1] });
  state.redo();
  roundTrip();
});

it('blocks an excluded cell and restores the obscured stroke in one undo', () => {
  const { state, store, check, answer, roundTrip } = setup(rings);
  const [line] = Object.values(answer([1, 1, 1, 1]).lines);
  expect(state.addLine(line)).toBeTruthy();
  expect(state.addSymbol({ ...mark, cellId: line.from!, symbolType: 'line-d2' })).toBeTruthy();
  expect(state.addLine(line)).toBe('');
  expect(Object.values(store.getState().puzzle.answer.lines)).toHaveLength(0);
  state.undo();
  expect(check().state).toEqual({ line: [1, null, null, null] });
  expect(state.addNumber({ ...digit, cellId: line.from!, value: '1' })).toBe('');
  state.redo();
  roundTrip();
});

it('distinguishes circle colors from a gray background, rotations, aliases and other point kinds', () => {
  const { program, state, check } = setup(pearls);
  const at = lattice({ ...state, referenceMode: 'topology' })!.rows[0][0];
  for (const token of ['unused', 'question', 'circle', 'white:1', 'gray:?', 'gray ', 2]) {
    expect(boardForRelation(program.constraints, { h: 2, w: 2, cells: [token, null, null, null] })?.sample).toBeUndefined();
  }
  expect(state.addSymbol({ ...mark, cellId: at, symbolType: 'circle-gray', rotation: 90 })).toBe('');
  expect(state.addSymbol({ ...mark, cellId: at, symbolType: 'circle-gray', pointType: 'vertex' })).toBe('');
  expect(state.addSymbol({ ...mark, cellId: at, symbolType: 'circle-gray' })).toBeTruthy();
  expect(check().puzzle.cells[0]).toBe('gray');
  state.undo();
  expect(check().puzzle.cells[0]).toBe('white');
});

it('snaps to an actual frame midpoint across the frame and rejects missing or ambiguous references', () => {
  const { store, program } = setup(around);
  const read = (file: string, id: string) => {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const { grid, topology, useTopology } = store.getState();
    const problem = createEmptyElements(), answer = createEmptyElements();
    const view = { grid, topology, useTopology, currentSchemaId: null, puzzle: { problem, answer } };
    expect(topology!.vertices.has('a|b') && topology!.cells.has('a|b')).toBe(true);
    const edge = topology!.edges.get(id)!;
    const tap = { x: edge.midpoint.x, y: edge.midpoint.y - 1 };
    expect(resolveEdgeClue(tap, view)?.id).toBe(id);
    expect(resolveEdgeClue({ x: tap.x, y: tap.y - grid.cellSize }, view)).toBeNull();
    const project = () => programRequest(program, view, 'check').state;
    answer.symbols.a = { ...cross, cellId: id, id: 'a' };
    const result = project();
    answer.symbols.a.pointType = 'vertex';
    expect(project).toThrow();
    answer.symbols.a.pointType = 'edge';
    topology!.edges.set('extra', { ...edge, id: 'extra' });
    expect(resolveEdgeClue(tap, view)).toBeNull();
    expect(project).toThrow();
    topology!.edges.delete('extra');
    topology!.edges.delete(id);
    expect(project).toThrow();
    return result;
  };
  const file = JSON.stringify(opaque);
  expect(read(file, 'a|b')).toEqual({ vertexLine: [0, ...Array(11).fill(null)] });
  const mapped = structuredClone(opaque);
  const { edges } = mapped.topologySettings.topology;
  edges.reverse();
  expect(read(JSON.stringify(mapped), 'a|b')).toEqual({ vertexLine: [0, ...Array(11).fill(null)] });
});

it.each([
  ['number,white,black,question', 'rectangle_links::Rectangles::Chain', ':'],
  ['white,black,number', 'measured_circuits::Kind::Balance', '/'],
])('preserves independent numbers and pearl colors for %s', (alphabet, operator, separator) => {
  const file = pathBoard({ name: 'Letters', operator, tools: alphabet.split(','), layer: 'line',
    cells: ['black' + separator + '2', 1, null, 'white'] });
  const { state, check, roundTrip, program } = setup(file);
  const cellId = lattice({ ...state, referenceMode: 'topology' })!.rows[0][0];
  const read = () => check().puzzle.cells[0];
  const change = () => state.addSymbol({ ...mark, cellId, symbolType: 'circle' });
  expect(change()).toBeTruthy();
  expect(read()).toBe('white' + separator + '2');
  const id = state.addNumber({ ...digit, cellId, value: '3' });
  expect(id).toBeTruthy();
  expect(read()).toBe('white' + separator + '3');
  state.removeNumber(id);
  expect(read()).toBe('white');
  state.undo();
  expect(read()).toBe('white' + separator + '3');
  if (separator === ':') {
    state.updateNumber(id, '?');
    expect(read()).toBe('question');
    state.undo();
    expect(read()).toBe('white:3');
    expect(state.addNumber({ ...digit, cellId, value: '?' })).toBeTruthy();
    expect(read()).toBe('question');
    expect(change()).toBeTruthy();
    expect(read()).toBe('white');
  }
  roundTrip();
  for (const bad of ['black:?', 'gray:1', 'black' + separator + '01', 'white' + separator + '5',
    'white' + (separator === ':' ? '/' : ':') + '1']) {
    expect(boardForRelation(program.constraints, { h: 2, w: 2, cells: [bad, null, null, null] })?.sample).toBeUndefined();
  }
});

it('replaces both parts of a circled number with a blocked cell and restores them together', () => {
  const file = pathBoard({ name: 'Circled', operator: 'pair_routes::Kind::Elastic',
    tools: ['circle', 'number', 'question', 'unused'], layer: 'line', cells: ['circle:?', null, null, null] });
  const { state, check, roundTrip } = setup(file);
  const cellId = lattice({ ...state, referenceMode: 'topology' })!.rows[0][0];
  const read = () => check().puzzle.cells[0];
  expect(state.addSymbol({ ...mark, cellId, symbolType: 'line-d2' })).toBeTruthy();
  expect(read()).toBe('unused');
  expect(state.addNumber({ ...digit, cellId, value: '2' })).toBeTruthy();
  expect(read()).toBe(2);
  state.undo();
  expect(read()).toBe('unused');
  state.undo();
  expect(read()).toBe('circle:?');
  roundTrip();
});

it('keeps optional rooms scoped to the declared profile and honors a bounded clue domain', () => {
  const make = (name: string) => pathBoard({ name, operator: 'moving::Moving::' + name,
    tools: ['number-zero', 'circle', 'region'], layer: 'line', cells: [1, null, null, null] });
  const { program, roundTrip } = setup(make('Bonsan'));
  roundTrip();
  const required = program.constraints.map(c =>
    c.type === 'relation' ? { ...c, operator: 'moving::Moving::Sato' } : c);
  expect(boardForRelation(required, make('Sato').records[0].boardSample)?.sample).toBeUndefined();
  const { state } = setup(pathBoard({ name: 'Turns', operator: 'measured_circuits::Kind::Around',
    tools: ['number-zero', 'question'], layer: 'line', cells: [0, 3, 'question', null] }));
  const cellId = lattice({ ...state, referenceMode: 'topology' })!.rows[1][1];
  expect(state.addNumber({ ...digit, cellId, value: '4' })).toBe('');
  expect(state.addNumber({ ...digit, cellId, value: '3' })).toBeTruthy();
});
