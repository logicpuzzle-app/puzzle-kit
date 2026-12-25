import { expect, it } from 'vitest';
import city from '../../e2e/fixtures/number-city.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { lattice } from '../constraints/helpers/lattice';
import { inputDomain } from '../constraints/helpers/numberDomain';
import { digitLimits } from '../rule-kit/answerPlan';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';

const runtime = readRuleRuntime(city, puzzleKitHost);
const [program] = runtime.programs;
const [record] = city.records;
const sample = record.boardSample;
const install = (row: unknown) => readRuleRuntime({ ...city, records: [row] }, puzzleKitHost).programs[0];
const digit = { layer: 'answer', position: 'center', color: '#1155aa', size: 'large' } as const;

it('uses the district ranking only with its exact tools, clue types and value output', () => {
  const { editor, solver } = record;
  expect(program.board).toMatchObject({ answer: 'number', fixed: [], numberClues: 'fixed', region: true, sample });
  expect(install({ ...record, solver: { ...solver, constraints: [...solver.constraints].reverse() } }).board)
    .toEqual(program.board);
  const alt = (tool: string) => ({
    editor: { ...editor, tools: [...editor.tools, tool] },
    solver: { ...solver, constraints: [...solver.constraints, { type: 'tool', tool }] },
  });
  for (const invalid of [
    alt('unused'), alt('question'), { editor: { ...editor, profile: {} } },
    { boardSample: { ...sample, borders: [0, 0, 0, 0, 1, 1, 1] } },
    { boardSample: { ...sample, borders: sample.borders.slice(1) } },
    ...[0, 4, '?', 'unused', 'question', '2'].map(v => ({ boardSample: { ...sample, cells: [v, ...sample.cells.slice(1)] } })),
  ]) expect(install({ ...record, ...invalid }).board).toBeUndefined();
});

it('fits strictly decreasing, positive district areas independently in each city', () => {
  const board = program.board!;
  if (board.answer !== 'number') throw Error('Missing district digits');
  for (const [w, max] of [[1, 1], [2, 1], [3, 2], [5, 2], [6, 3], [9, 3], [10, 4], [44, 8], [45, 9]]) {
    expect(digitLimits(board.digits, { h: 1, w, borders: Array(w - 1).fill(0) })).toEqual(Array(w).fill(max));
  }
  expect(digitLimits(board.digits, { h: 1, w: 10, borders: [1, 0, 0, 1, 0, 0, 0, 0, 0] }))
    .toEqual([1, 2, 2, 2, 3, 3, 3, 3, 3, 3]);
});

it('re-evaluates a selected district after a city border edit and undo without dropping an invalid answer', () => {
  const split = { ...sample, cells: [1, null, 1, 2, null, 1], borders: [0, 0, 0, 0, 1, 1, 1] };
  const installed = install({ ...record, boardSample: split });
  const { store } = createProgramSession(installed, 'Cities', true);
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const cellId = b.cell(1, 1)!.id;
  const max = () => inputDomain(store.getState(), 'answer', cellId)?.max;
  const check = () => programRequest(installed, store.getState(), 'check');
  expect(max()).toBe(2);
  expect(inputDomain(state, 'problem', cellId)?.max).toBe(2);
  expect(state.addNumber({ ...digit, value: '3', cellId })).toBe('');
  expect(state.addNumber({ ...digit, layer: 'problem', value: '3', cellId })).toBe('');
  expect(state.addNumber({ ...digit, value: '1', cellId: b.cell(0, 0)!.id })).toBe('');
  const line = Object.values(state.puzzle.problem.lines)[0];
  state.removeLine(line.id);
  expect(max()).toBe(3);
  const answer = state.addNumber({ ...digit, value: '3', cellId });
  expect(check().state.value).toEqual([1, null, 1, 2, 3, 1]);
  state.addLine(line);
  expect(max()).toBe(2);
  expect(check).toThrow();
  expect(store.getState().puzzle.answer.numbers[answer]).toMatchObject({ cellId, value: '3' });
  state.undo();
  expect(max()).toBe(3);
  state.undo();
  state.undo();
  expect(check().puzzle).toEqual(split);
});

it('round-trips only editable digits and rejects incompatible worker responses', () => {
  const session = createProgramSession(program, 'Districts', true);
  const state = session.store.getState();
  expect(programRequest(program, state, 'check').state.value).toEqual(sample.cells);
  expect(programRequest(program, state, 'judge').state.value).toEqual([1, 0, 1, 2, 0, 3]);
  const view = solverBoard(state, program);
  const prepared = prepareRuleBoard(program, view.grid, view.problem);
  expect(prepared.request.puzzle).toEqual(sample);
  const read = (value: number[]) => view.result(prepared.result({ status: 'unique', facts: { value } })).answer!;
  for (const value of [[1, 4, 1, 2, 2, 3], [1, 0, 1, 2, 2, 3], [1, 1, 1, 2, 2, 2]]) expect(() => read(value)).toThrow();
  const value = [1, 1, 1, 2, 2, 3];
  const answer = read(value);
  expect(Object.values(answer.numbers)).toHaveLength(2);
  session.store.setState({ puzzle: { ...state.puzzle, answer } });
  const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
  const { session: opened } = readBoardFile(saved, runtime, true);
  const submitted = programRequest(opened.program, opened.store.getState(), 'judge');
  expect(submitted.puzzle).toEqual(sample);
  expect(submitted.state.value).toEqual(value);
});

it('follows a retained cell key across a move even when a vertex has the same key', () => {
  const { store } = createProgramSession(program, 'Districts');
  const project = (file: string) => {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const { grid, topology, useTopology } = store.getState();
    const problem = createEmptyElements(), answer = createEmptyElements();
    const read = () => programRequest(program, { grid, topology, useTopology, currentSchemaId: null,
      puzzle: { problem, answer } }, 'check').state.value;
    const mark = { ...digit, id: 'A', cellId: 'a|b', value: '2' };
    answer.numbers.A = mark;
    const initial = read();
    for (const extra of [{ cellId: 'cell-92-99' }, { value: '3' }, { value: '02' }]) {
      answer.numbers.A = { ...mark, ...extra };
      expect(read).toThrow();
    }
    answer.numbers.A = mark;
    answer.numbers.b = { ...mark, id: 'b' };
    expect(read).toThrow();
    return initial;
  };
  const file = JSON.stringify(opaque);
  expect(project(file)).toEqual([2, null, null, null]);
  expect(project(file.replaceAll('"a|b"', '"retired"').replaceAll('"A"', '"a|b"'))).toEqual([null, null, 2, null]);
});
