import { expect, it } from 'vitest';
import oneUp from '../../e2e/fixtures/one-up.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { lattice } from '../constraints/helpers/lattice';
import { inputDomain } from '../constraints/helpers/numberDomain';
import { answerControls } from '../rule-kit/answerControls';
import { digitLimits } from '../rule-kit/answerPlan';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';

const runtime = readRuleRuntime(oneUp, puzzleKitHost);
const [program] = runtime.programs;
const [row] = oneUp.records;
const install = (record: unknown) => readRuleRuntime({ ...oneUp, records: [record] }, puzzleKitHost).programs[0];
const sample = row.boardSample;
const digit = { layer: 'answer', position: 'center', color: '#1155aa', size: 'large' } as const;

it('accepts only walls in the editor and digits in the player', () => {
  expect(program.board).toMatchObject({ answer: 'number', region: true, fixed: [], sample });
  expect(program.board?.numeric).toBeUndefined();
  expect(program.board?.number).toBeUndefined();
  expect(answerControls(program.board!).choices[0].hint).toBe('ruleDb.fillSectionNumbers');
  const { editor, solver } = row;
  expect(install({ ...row, solver: { ...solver, constraints: [...solver.constraints].reverse() } }).board)
    .toEqual(program.board);
  for (const change of [
    { editor: { ...editor, profile: {} } },
    { editor: { ...editor, tools: ['number', 'region'] },
      solver: { ...solver, constraints: [{ type: 'tool', tool: 'number' }, ...solver.constraints] } },
    { boardSample: { ...sample, borders: sample.borders.slice(1) } },
    { boardSample: { ...sample, borders: [0, 1, 1, 0, 1, 0, 2] } },
    ...[0, 1, 'unused', 'question'].map(v => ({ boardSample: { ...sample, cells: [v, ...sample.cells.slice(1)] } })),
  ]) expect(install({ ...row, ...change }).board).toBeUndefined();
});

it('splits both axes at loose walls even when the cells lie in the same connected room', () => {
  const board = program.board!;
  if (board.answer !== 'number') throw Error('Missing section digits');
  const limits = (borders?: number[]) => digitLimits(board.digits, { h: 2, w: 3, borders });
  expect(limits(sample.borders)).toEqual([1, 2, 1, 1, 2, 2]);
  expect(limits([1, 0, 0, 0, 0, 0, 0])).toEqual([1, 2, 2, 2, 2, 2]);
  expect(limits([0, 0, 0, 0, 0, 1, 0])).toEqual([2, 1, 2, 2, 1, 2]);
  expect(digitLimits(board.digits, { h: 1, w: 3, borders: [0, 0] })).toEqual([1, 1, 1]);
  for (const borders of [undefined, [1], [0, 0, 0, 0, 0, 0, -1]]) expect(() => limits(borders)).toThrow();
});

// On two rows, a cell allows 2 exactly when both its vertical neighbour
// and at least one horizontal neighbour are reachable in one step.
it.each([0, 1, 2, 3, 4, 5, 6, 7])('matches every horizontal cut with vertical mask %i', vertical => {
  const board = program.board!;
  if (board.answer !== 'number') throw Error('Missing section digits');
  for (let horizontal = 0; horizontal < 16; horizontal++) {
    const mask = (vertical << 4) | horizontal;
    const borders = Array.from({ length: 7 }, (_, i) => (mask >> i) & 1);
    const data = { ...sample, borders };
    const installed = { ...program, board: { ...board, sample: data } };
    const state = createProgramSession(installed, 'Sections', true).store.getState();
    const b = lattice({ ...state, referenceMode: 'topology' })!;
    const expected = [0, 2].flatMap(i => [
      borders[4] || borders[i] ? 1 : 2,
      borders[5] || borders[i] && borders[i + 1] ? 1 : 2,
      borders[6] || borders[i + 1] ? 1 : 2,
    ]);
    expect(b.rows.flat().map(key => inputDomain(state, 'answer', key)?.max)).toEqual(expected);
    const { puzzle } = programRequest(installed, state, 'check');
    expect(puzzle).toEqual(data);
    expect(digitLimits(board.digits, puzzle)).toEqual(expected);
  }
});

it('re-evaluates each cell after editing, undo and redo even without printed numbers', () => {
  const { store } = createProgramSession(program, 'Sections', true);
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const cellId = b.cell(0, 0)!.id;
  const limits = () => b.rows.flat().map(key => inputDomain(store.getState(), 'answer', key)?.max);
  const check = () => programRequest(program, store.getState(), 'check');
  expect(inputDomain(state, 'problem', cellId)).toBeUndefined();
  expect(inputDomain(state, 'answer', 'cell-92-99')?.max).toBe(0);
  expect(limits()).toEqual([1, 2, 1, 1, 2, 2]);
  expect(state.addNumber({ ...digit, cellId, value: '2' })).toBe('');
  expect(check().state.value).toEqual(sample.cells);
  const walls = Object.values(state.puzzle.problem.lines);
  for (const line of walls) state.removeLine(line.id);
  expect(limits()).toEqual([2, 2, 2, 2, 2, 2]);
  expect(state.addNumber({ ...digit, cellId, value: '2' })).toBeTruthy();
  expect(check().state.value).toEqual([2, null, null, null, null, null]);
  state.undo();
  walls.forEach(() => state.undo());
  expect(check().puzzle).toEqual(sample);
  expect(limits()).toEqual([1, 2, 1, 1, 2, 2]);
  walls.forEach(() => state.redo());
  expect(limits()).toEqual([2, 2, 2, 2, 2, 2]);
});

it('retains wall and digit slots through a save and rejects results outside either section', () => {
  const session = createProgramSession(program, 'Sections', true);
  const state = session.store.getState();
  const view = solverBoard(state, program);
  const prepared = prepareRuleBoard(program, view.grid, view.problem);
  expect(prepared.request.puzzle).toEqual(sample);
  const read = (value: number[]) => view.result(prepared.result({ status: 'unique', facts: { value } })).answer!;
  for (const value of [[2, 2, 1, 1, 1, 2], [1, 2, 2, 1, 1, 2], [1, 2, 1, 0, 1, 2]]) expect(() => read(value)).toThrow();
  const value = [1, 2, 1, 1, 1, 2];
  const answer = read(value);
  expect(Object.values(answer.numbers)).toHaveLength(6);
  session.store.setState({ puzzle: { ...state.puzzle, answer } });
  const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
  const { session: opened } = readBoardFile(saved, runtime, true);
  const submitted = programRequest(opened.program, opened.store.getState(), 'judge');
  expect(submitted.puzzle).toEqual(sample);
  expect(submitted.state.value).toEqual(value);
});

it('resolves current cells and rejects stale walls, duplicate answers and extraneous givens', () => {
  const { store } = createProgramSession(program, 'Sections');
  const project = (file: string) => {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const { grid, topology, useTopology } = store.getState();
    const problem = createEmptyElements(), answer = createEmptyElements();
    const read = () => programRequest(program, { grid, topology, useTopology, currentSchemaId: null,
      puzzle: { problem, answer } }, 'check').state.value;
    const mark = { ...digit, id: 'A', cellId: 'a|b', value: '2' };
    answer.numbers.A = mark;
    const initial = read();
    for (const cellId of ['cell-92-99', mark.cellId]) {
      answer.numbers.b = { ...mark, cellId, id: 'b' };
      expect(read).toThrow();
    }
    delete answer.numbers.b;
    problem.numbers.g = { ...mark, layer: 'problem', cellId: 'cell-0-0', value: '1', id: 'g' };
    expect(read).toThrow();
    delete problem.numbers.g;
    problem.lines.edge = { ...Object.values(createProgramSession(program, 'Sections', true)
      .store.getState().puzzle.problem.lines)[0], id: 'edge', edgeId: 'edge-h-92-99' };
    expect(read).toThrow();
    return initial;
  };
  const file = JSON.stringify(opaque);
  expect(project(file)).toEqual([2, null, null, null]);
  expect(project(file.replaceAll('"a|b"', '"retired"').replaceAll('"A"', '"a|b"'))).toEqual([null, null, 2, null]);
});
