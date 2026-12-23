import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { blackShading, circleShading, numberPack, numberShading } from '../../e2e/fixtures/number-shading';
import { createEmptyElements } from '../store/slices/elements/state';
import { attachRuntime, importRows } from '../rules/database';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { programInput } from '../rule-kit/branchExamples';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';

const record = numberShading();
const load = (item: unknown) => readRuleRuntime({ ...numberPack(), records: [item] }, puzzleKitHost);
const runtime = load(record);
const [program] = runtime.programs;

it('checks the entire installed number interface and rejects extra fields, tools, layers and rules', () => {
  expect(program.board).toMatchObject({ number: 'number', numberClues: 'white', region: false,
    numeric: { min: 1, marks: ['?'] }, sample: record.boardSample });
  const { boardSample, solver } = record;
  for (const other of [numberShading('unknown'), numberShading('sight_shading::Kind::Chute', 'number-zero'),
    { ...record, editor: { ...record.editor, profile: { topology: 'diagonal' } } },
    { ...record, solver: { ...solver, constraints: [...solver.constraints, { type: 'action', action: 'shade' }] } },
    { ...record, player: { layers: ['value'] }, solver: { ...solver, constraints:
      solver.constraints.map(c => c.type === 'output' ? { type: 'output', layer: 'value' } : c) } },
    ...[undefined, { ...boardSample, shapeBank: [] }, { ...boardSample, shape: 'other' },
      ...[0, 10, '1', 'circle'].map(cell => ({ ...boardSample, cells: [cell, ...boardSample.cells.slice(1)] }))]
      .map(sample => ({ ...record, boardSample: sample }))]) {
    expect(load(other).programs[0].board).toBeUndefined();
  }
  const [row] = attachRuntime({ source: 'file', rows: importRows({ ...record, id: 'renamed', name: 'LITS',
    solver: { genre: 'renamed', constraints: [...solver.constraints].reverse() }, boardSample: { shape: 'other' } }) }, runtime).rows;
  expect(row.program).toBe(program);
  expect(row.board?.sample).toEqual(boardSample);
  expect(() => programInput({ ...program, board: { ...program.board!, numberClues: undefined } })).toThrow();
});

it('preserves white clues and distinguishes an empty cell from explicit white on partial checks', () => {
  const session = createProgramSession(program, 'Example', true);
  const { store } = session;
  const input = () => programRequest(program, store.getState(), 'check');
  expect(input().puzzle).toEqual(record.boardSample);
  expect(input().state.shade).toEqual([0, 0, null, null, 0, null, null, null, null]);
  const mark = Object.values(store.getState().puzzle.problem.numbers).find(n => n.value === '?')!;
  store.getState().removeNumber(mark.id);
  expect(input().state.shade?.[4]).toBeNull();
  store.getState().undo();
  expect(input().puzzle).toEqual(record.boardSample);
  const file = JSON.parse(writeBoardFile(session, 'play', runtime));
  const opened = readBoardFile(file, runtime, false).session;
  expect(programRequest(opened.program, opened.store.getState(), 'check')).toEqual(input());
  expect(() => readBoardFile(file, load(numberShading('sight_shading::Kind::City')), false)).toThrow();
  const view = solverBoard(store.getState(), program);
  const prepared = prepareRuleBoard(program, view.grid, view.problem);
  expect(() => prepared.result({ status: 'unique', facts: { shade: [0, 0, 1, 0, 1, 0, 0, 1, 0] } })).toThrow();
});

it('uses current cell references for clues, even if another kind or another position has the same ID', () => {
  const { store } = createProgramSession(program, 'Example');
  const input = JSON.stringify(opaque);
  const read = (file: string) => {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const { grid, useTopology, topology } = store.getState();
    const problem = createEmptyElements(), answer = createEmptyElements();
    const state = { grid, useTopology, topology, currentSchemaId: null, puzzle: { problem, answer } };
    const clue = { id: 'annotation', cellId: 'a|b', layer: 'problem', value: '?', position: 'center', size: 'large' } as const;
    problem.numbers[clue.id] = clue;
    const request = () => programRequest(program, state, 'check');
    const cells = request().puzzle.cells;
    answer.surfaces.ink = { id: 'ink', cellId: clue.cellId, color: '#000000', layer: 'answer' };
    expect(request).toThrow();
    delete answer.surfaces.ink;
    for (const difference of [{ cellId: 'vertex-99-99' }, { cellId: 'cell-1-1' }, { layer: 'answer' as const },
      { position: 'corner' as const }, { value: '0' }, { value: '5' }, { value: '01' }]) {
      problem.numbers[clue.id] = { ...clue, ...difference };
      expect(request).toThrow();
    }
    return cells;
  };
  expect(read(input)).toEqual(['question', null, null, null]);
  const moved = input.replaceAll('"a|b"', '"retired"').replaceAll('"A"', '"a|b"');
  expect(read(moved)).toEqual([null, null, 'question', null]);
});

it('keeps the unnumbered circle distinct from zero through edits and board files', () => {
  for (const operator of ['kurotto::Kurotto', 'sight_shading::Kind::Island', 'sight_shading::Kind::Oasis']) {
    const pack = load(circleShading(operator));
    const [installed] = pack.programs;
    expect(installed.board?.numeric).toMatchObject({ min: 0, marks: ['?'], clueFrame: 'circle' });
    expect(load(numberShading(operator)).programs[0].board).toBeUndefined();
    const session = createProgramSession(installed, 'Circles', true);
    const store = session.store;
    const original = programRequest(installed, store.getState(), 'check');
    const clue = Object.values(store.getState().puzzle.problem.numbers).find(n => n.value === '?')!;
    expect(original.puzzle.cells[4]).toBe('question');
    store.getState().updateNumber(clue.id, '0');
    const file = JSON.parse(writeBoardFile(session, 'edit', pack));
    const loaded = readBoardFile(file, pack, true).session;
    expect(loaded.store.getState().workspaceNumbers?.problem?.clueFrame).toBe('circle');
    expect(programRequest(loaded.program, loaded.store.getState(), 'check').puzzle.cells[4]).toBe(0);
    store.getState().undo();
    expect(programRequest(installed, store.getState(), 'check')).toEqual(original);
    store.getState().removeNumber(clue.id);
    expect(programRequest(installed, store.getState(), 'check').puzzle.cells[4]).toBeNull();
  }
});

it('keeps shaded number clues in the problem, including while restoring and clearing a solution', () => {
  const pack = load(blackShading());
  const [installed] = pack.programs;
  const session = createProgramSession(installed, 'Black clues', true);
  const { store } = session;
  const state = store.getState();
  const input = () => programRequest(installed, store.getState(), 'check');
  const empty = [1, null, 1, null, null, null];
  expect(input().state.shade).toEqual(empty);
  expect(programRequest(installed, state, 'judge').state.shade).toEqual([1, 0, 1, 0, 0, 0]);
  const clues = Object.values(state.puzzle.problem.numbers);
  expect(clues.map(n => n.value)).toEqual(expect.arrayContaining(['1', '?']));
  const view = solverBoard(state, installed);
  const { result } = prepareRuleBoard(installed, view.grid, view.problem);
  const solve = (shade: number[]) => view.result(result({ status: 'unique', facts: { shade } })).answer!;
  expect(() => solve([1, 0, 0, 0, 1, 1])).toThrow();
  const solution = [1, 0, 1, 0, 1, 1];
  const answer = solve(solution);
  const marks = Object.values(answer.surfaces);
  expect(marks).toHaveLength(2);
  for (const mark of marks) expect(clues.some(n => n.cellId === mark.cellId)).toBe(false);
  store.setState({ puzzle: { ...state.puzzle, answer } });
  const data = JSON.parse(writeBoardFile(session, 'play', pack));
  const restored = readBoardFile(data, pack, true).session;
  expect(programRequest(restored.program, restored.store.getState(), 'judge').state.shade).toEqual(solution);
  expect(Object.values(restored.store.getState().puzzle.answer.surfaces)).toHaveLength(2);
  for (const displayMode of ['dot', 'fill'] as const) {
    const overlap = createEmptyElements();
    overlap.surfaces.extra = { id: 'extra', cellId: clues[0].cellId, layer: 'answer', color: '#000', displayMode };
    store.setState({ puzzle: { ...state.puzzle, answer: overlap } });
    expect(input).toThrow('Answer overlaps a fixed clue');
    expect(() => writeBoardFile(session, 'play', pack)).toThrow();
  }
  store.setState({ puzzle: { ...state.puzzle, answer: createEmptyElements() } });
  expect(input().state.shade).toEqual(empty);
  const question = clues.find(n => n.value === '?')!;
  state.removeNumber(question.id);
  expect(input().state.shade).toEqual([1, null, null, null, null, null]);
  state.undo();
  expect(input().state.shade).toEqual(empty);
});

const engine = process.env.RULE_KIT_TEST_ENGINE;
it.runIf(!!engine)('keeps none, multiple and unique results from the actual provider for numbered shading', () => {
  for (const [operator, cells, expected] of [
    ['sight_shading::Kind::City', record.boardSample.cells, 'none'],
    ['sight_shading::Kind::Chute', record.boardSample.cells, 'unique'],
    ['sight_shading::Kind::Chute', [1, null, null, null, 'question', null, null, null, null], 'multiple'],
  ] as const) {
    const [installed] = load({ ...numberShading(operator), boardSample: { ...record.boardSample, cells } }).programs;
    const { store } = createProgramSession(installed, 'Test', true);
    const view = solverBoard(store.getState(), installed);
    const { request, result } = prepareRuleBoard(installed, view.grid, view.problem);
    expect(request.constraints).toEqual(installed.constraints);
    const response = spawnSync(engine!, ['request'], {
      input: JSON.stringify(request) + '\n', encoding: 'utf8', timeout: 10000,
    });
    expect(response.status).toBe(0);
    const data = JSON.parse(response.stdout);
    expect(data.status).toBe(expected);
    if (expected === 'unique') {
      const answer = view.result(result(data)).answer!;
      const state = store.getState();
      expect(programRequest(installed, { ...state, puzzle: { ...state.puzzle, answer } }, 'judge').state.shade)
        .toEqual([0, 0, 1, 0, 0, 0, 0, 1, 0]);
    }
  }
});
