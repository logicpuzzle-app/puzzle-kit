import { expect, it } from 'vitest';
import fixture from '../../e2e/fixtures/answer-divisions.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { lattice } from '../constraints/helpers/lattice';
import { boardForRelation, grayClueColor } from '../rule-kit/boardPlan';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';

function borderRequest(...args: Parameters<typeof programRequest>) {
  const request = programRequest(...args);
  if (!('border' in request.state)) throw Error('Missing border output');
  return { ...request, state: request.state };
}

const runtime = readRuleRuntime(fixture, puzzleKitHost);
const [uso, family, chocolate] = runtime.programs;
const digit = { layer: 'problem', position: 'center', color: '#000000', size: 'large' } as const;
const cross = { layer: 'answer', pointType: 'edge', symbolType: 'cross', color: 'blue', size: 'medium', rotation: 0 } as const;

it.each(runtime.programs)('requires the correct inputs for $doc.name and uses shared edges only', program => {
  const { constraints, board } = program;
  expect(board).toMatchObject({ answer: 'path', path: 'border', region: false, edgeCrosses: true });
  const sample = board!.sample!;
  expect(boardForRelation([...constraints].reverse(), sample)?.sample).toEqual(sample);
  expect(boardForRelation(constraints, { ...sample, borders: [0, 1, 0, 1] })?.sample).toBeUndefined();
  expect(boardForRelation(constraints, sample, 'hex')).toBeUndefined();
  expect(boardForRelation(constraints.map(c => c.type === 'output' ? { ...c, layer: 'line' } : c))).toBeUndefined();
  const session = createProgramSession(program, 'Parts', true);
  const { store, controls } = session;
  expect(controls.choices.map(c => c.kind)).toEqual(['edge', 'cross']);
  const state = store.getState();
  expect(state.workspaceBorders).toEqual({ answer: 'interior' });
  const check = () => borderRequest(program, store.getState(), 'check');
  expect(check().puzzle).toEqual(sample);
  expect(check().state.border).toEqual(Array(4).fill(null));
  const view = solverBoard(state, program);
  const { result } = prepareRuleBoard(program, view.grid, view.problem);
  const border = program === chocolate ? [0, 0, 1, 1] : [1, 1, 0, 0];
  const answer = view.result(result({ status: 'unique', facts: { border } })).answer!;
  expect(borderRequest(program, { ...state, puzzle: { ...state.puzzle, answer } }, 'check').state).toEqual({ border });
  const [line] = Object.values(answer.lines);
  expect(line.lineTarget).toBe('edge');
  const grid = lattice({ ...state, referenceMode: 'topology' })!;
  const first = grid.rows[0][0];
  const missing = ['cell-0-0', 'cell-92-99', 'cell-43-24', 'missing', 'gone'].find(id => !grid.cells.has(id))!;
  expect(state.addNumber({ ...digit, cellId: first, layer: 'answer', value: '1' })).toBe('');
  expect(state.addNumber({ ...digit, cellId: missing, value: '1' })).toBe('');
  expect(state.addSurface({ cellId: first, layer: 'answer', color: '#000000' })).toBe('');
  expect(state.addSymbol({ ...cross, cellId: line.edgeId!, rotation: 45 })).toBe('');
  expect(state.addLine(line)).toBeTruthy();
  expect(state.addSymbol({ ...cross, cellId: line.edgeId! })).toBeTruthy();
  expect(Object.values(store.getState().puzzle.answer.lines)).toHaveLength(0);
  expect(check().state.border.filter(x => x === 0)).toHaveLength(1);
  state.undo();
  expect(check().state.border.filter(x => x === 1)).toHaveLength(1);
  state.redo();
  const file = writeBoardFile(session, 'play', runtime);
  const copy = readBoardFile(JSON.parse(file), runtime, true).session;
  expect(borderRequest(copy.program, copy.store.getState(), 'check')).toEqual(check());
  expect(check().puzzle).toEqual(sample);
});

it.each([family, chocolate])('keeps independent clue parts during replacement, erase and undo in $doc.name', program => {
  const circle = program === family;
  const mark = circle ? 'circle' : 'gray';
  const { store } = createProgramSession(program, 'Clues', true);
  const state = store.getState();
  const cellId = lattice({ ...state, referenceMode: 'topology' })!.rows[0][0];
  const read = () => borderRequest(program, store.getState(), 'check').puzzle.cells[0];
  const put = (value: string) => state.addNumber({ ...digit, cellId, value });
  expect(put('?')).toBeTruthy();
  expect(read()).toBe(mark + ':?');
  const n = put('3');
  expect(read()).toBe(mark + ':3');
  state.removeNumber(n);
  expect(read()).toBe(mark);
  state.undo();
  expect(read()).toBe(mark + ':3');
  const { symbols, surfaces } = store.getState().puzzle.problem;
  if (circle) state.removeSymbol(Object.values(symbols).find(s => s.cellId === cellId)!.id);
  else state.removeSurface(Object.values(surfaces).find(s => s.cellId === cellId)!.id);
  expect(read()).toBe(3);
  if (circle) state.addSymbol({ ...cross, cellId, layer: 'problem', pointType: 'cell', symbolType: 'circle' });
  else state.addSurface({ cellId, layer: 'problem', displayMode: 'fill', color: grayClueColor });
  expect(read()).toBe(mark + ':3');
  state.undo();
  expect(read()).toBe(3);
  state.redo();
  expect(read()).toBe(mark + ':3');
});

it('accepts only canonical combinations within the numeric domain', () => {
  for (const program of [uso, family, chocolate]) {
    const read = (value: unknown) => boardForRelation(program.constraints, {
      h: 2, w: 2, cells: [value, null, null, null],
    })?.sample;
    for (const v of ['question', 1, 4]) expect(read(v)).toBeDefined();
    for (const v of ['circle:01', 'gray:+1', 'gray:0', 'gray:question', 'circle:5', 'gray:5', 'circle:1:2',
      'circle:', 'gray: ', 'question:?', true, '?', -1, '0', 5]) expect(read(v), String(v)).toBeUndefined();
    for (const v of ['circle', 'circle:?', 'circle:0', 'circle:4', 0]) expect(!!read(v)).toBe(program === family);
    for (const v of ['gray', 'gray:?', 'gray:4']) expect(!!read(v)).toBe(program === chocolate);
  }
});

it('ignores map order and refuses ambiguous, stale and out-of-frame edges', () => {
  const project = (file: string) => {
    const { store } = createProgramSession(uso, 'Parts');
    expect(store.getState().importPuzzle(file)).toBe(true);
    const { grid, topology, useTopology } = store.getState();
    const problem = createEmptyElements(), answer = createEmptyElements();
    const view = { grid, topology, useTopology, currentSchemaId: null, puzzle: { problem, answer } };
    const read = () => borderRequest(uso, view, 'check').state.border;
    const mark = { ...cross, id: 'a', cellId: 'border / 1' };
    expect(topology?.vertices.has('a') && topology.cells.has('a')).toBe(true);
    for (const cellId of ['a|b', 'edge-0-0', 'border / 1 ']) {
      answer.symbols.a = { ...mark, cellId };
      expect(read).toThrow();
    }
    answer.symbols.a = mark;
    const actual = read();
    const edge = topology!.edges.get(mark.cellId)!;
    topology!.edges.set('other', { ...edge, id: 'other' });
    expect(read).toThrow();
    topology!.edges.delete('other');
    topology!.edges.delete(edge.id);
    expect(read).toThrow();
    return actual;
  };
  const file = JSON.stringify(opaque);
  expect(project(file)).toEqual([0, null, null, null]);
  expect(project(file.replaceAll('"border / 1"', '"cell-0-0"').replaceAll('"border / 2"', '"border / 1"')))
    .toEqual([null, null, 0, null]);
});
