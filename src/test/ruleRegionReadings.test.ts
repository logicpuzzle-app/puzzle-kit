import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { positiveRooms, regionReading, roomTotal, twinRooms } from '../../e2e/fixtures/region-readings';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { programInput } from '../rule-kit/branchExamples';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';

const pack = regionReading();
const [record] = pack.records;
const sample = record.boardSample;
const load = (item: unknown) => readRuleRuntime({ ...pack, records: [item] }, puzzleKitHost);
const runtime = load(record);
const [program] = runtime.programs;

it('requires both the white number interface and the installed border reading', () => {
  expect(program.board).toMatchObject({ region: true, number: 'number-zero', numberClues: 'white',
    numeric: { min: 0, marks: ['?'] }, sample });
  const { editor, solver } = record;
  const constraints = [...solver.constraints].reverse();
  expect(load({ ...record, name: 'Other', solver: { ...solver, constraints } }).programs[0].board).toEqual(program.board);
  expect(() => load({ ...record, editor: { ...editor, tools: editor.tools.slice(0, 2) } })).toThrow('constraints.interface');
  for (const other of [regionReading('another::Kuro').records[0], regionReading('kurotto::Kurotto').records[0],
    { ...record, editor: { ...editor, profile: {} } },
    { ...record, editor: { ...editor, profile: { regions: true, topology: 'hex' } } },
    { ...record, solver: { ...solver, constraints: [...constraints, { type: 'action', action: 'shade' }] } },
    ...[{ borders: undefined }, { borders: sample.borders.slice(1) }, { borders: [0, 0, 0, 0, 1, 2, 1] },
      { cells: ['?', ...sample.cells.slice(1)] }, { cells: [-1, ...sample.cells.slice(1)] }, { shapeBank: [] }]
      .map(diff => ({ ...record, boardSample: { ...sample, ...diff } }))]) {
    expect(load(other).programs[0].board).toBeUndefined();
  }
  expect(() => programInput({ ...program, board: { ...program.board!, region: false } })).toThrow();
});

it('round-trips clues and dividers independently through the current board, history and files', () => {
  const session = createProgramSession(program, 'White regions', true);
  const { store } = session;
  const read = () => programRequest(program, store.getState(), 'check');
  expect(read().puzzle).toEqual(sample);
  expect(read().state.shade).toEqual([0, null, null, 0, null, 0]);
  const state = store.getState();
  const question = Object.values(state.puzzle.problem.numbers).find(n => n.value === '?')!;
  const [line] = Object.values(state.puzzle.problem.lines);
  state.removeLine(line.id);
  const edited = read();
  expect(edited.puzzle.cells).toEqual(sample.cells);
  expect(edited.puzzle.borders!.filter((v, i) => v !== sample.borders[i])).toHaveLength(1);
  state.removeNumber(question.id);
  expect(read().puzzle.borders).toEqual(edited.puzzle.borders);
  expect(read().state.shade?.[3]).toBeNull();
  state.undo();
  expect(read()).toEqual(edited);
  state.undo();
  expect(read().puzzle).toEqual(sample);
  state.redo();
  expect(read()).toEqual(edited);
  const saved = JSON.parse(writeBoardFile(session, 'edit', runtime));
  const { session: opened, mode } = readBoardFile(saved, runtime, false);
  expect(mode).toBe('edit');
  expect(programRequest(opened.program, opened.store.getState(), 'check')).toEqual(edited);
});

it('reads the zero from its cell after a move, independently of vertex IDs and annotation keys', () => {
  const { store } = createProgramSession(program, 'White regions');
  const project = (file: string) => {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const { grid, useTopology, topology } = store.getState();
    const problem = createEmptyElements();
    const read = () => programRequest(program, { grid, useTopology, topology, currentSchemaId: null,
      puzzle: { problem, answer: createEmptyElements() } }, 'check');
    const clue = { id: 'A', cellId: 'a|b', layer: 'problem', value: '0', position: 'center', size: 'large' } as const;
    problem.numbers[clue.id] = clue;
    const result = read();
    for (const cellId of ['cell-1-1', 'vertex-99-99']) {
      problem.numbers[clue.id] = { ...clue, cellId };
      expect(read).toThrow();
    }
    return result.puzzle;
  };
  const file = JSON.stringify(opaque);
  expect(project(file)).toMatchObject({ cells: [0, null, null, null], borders: [0, 0, 0, 0] });
  expect(project(file.replaceAll('"a|b"', '"retired"').replaceAll('"A"', '"a|b"')).cells).toEqual([null, null, 0, null]);
});

const engine = process.env.RULE_KIT_TEST_ENGINE;
for (const stone of [false, true]) {
  const [item] = positiveRooms(stone).records;
  const { editor, solver, boardSample } = item;
  const solution = stone ? [1, 0, 0, 1] : [0, 0, 1, 0, 0, 0, 0, 0, 0];
  it('keeps the positive room interface independent of the ' + (stone ? 'gravity' : 'wall') + ' condition', () => {
    const [installed] = load(item).programs;
    expect(installed.board).toMatchObject({ region: true, number: 'number', sample: boardSample,
      numeric: { min: 1, marks: [], shadeable: true } });
    expect(installed.board?.numberClues).toBeUndefined();
    for (const value of [0, -1, 'question']) {
      const cells = [value, ...boardSample.cells.slice(1)];
      expect(load({ ...item, boardSample: { ...boardSample, cells } }).programs[0].board).toBeUndefined();
    }
    for (const [tool, layer] of [['question', ''], ['', 'line']]) {
      const extra = tool ? { type: 'tool', tool } : { type: 'output', layer };
      const expanded = { ...item, solver: { ...solver, constraints: [...solver.constraints, extra] },
        editor: tool ? { ...editor, tools: [...editor.tools, tool] } : editor,
        player: layer ? { layers: ['shade', layer] } : item.player };
      expect(load(expanded).programs[0].board).toBeUndefined();
    }
    const { store } = createProgramSession(installed, 'Positive numbers', true);
    const state = store.getState();
    const initial = programRequest(installed, state, 'check');
    expect(initial.puzzle).toEqual(boardSample);
    expect(initial.state.shade).toEqual(solution.map(() => null));
    const view = solverBoard(state, installed);
    const prepared = prepareRuleBoard(installed, view.grid, view.problem);
    const response = { status: 'unique', facts: { shade: solution } };
    if (engine) {
      const result = spawnSync(engine, ['request'], {
        input: JSON.stringify(prepared.request) + '\n', encoding: 'utf8', timeout: 10_000,
      });
      expect(result.status).toBe(0);
      expect(JSON.parse(result.stdout)).toEqual(response);
    }
    const answer = view.result(prepared.result(response)).answer!;
    const submission = programRequest(installed, { ...state, puzzle: { ...state.puzzle, answer } }, 'judge');
    expect(submission.state.shade).toEqual(solution);
    expect(submission.puzzle).toEqual(boardSample);
  });
}

it('requires positive twin group sizes and the exact number and question tools', () => {
  const [item] = twinRooms().records;
  const { boardSample, editor, solver } = item;
  const [installed] = load(item).programs;
  expect(installed.board).toMatchObject({ region: true, number: 'number', marks: ['question'], sample: boardSample });
  for (const value of [0, -1, '?']) {
    const cells = [value, ...boardSample.cells.slice(1)];
    expect(load({ ...item, boardSample: { ...boardSample, cells } }).programs[0].board).toBeUndefined();
  }
  for (const tools of [['region', 'number'], ['region', 'number-zero', 'question']]) {
    const constraints = [...tools.map(tool => ({ type: 'tool', tool })), ...solver.constraints.slice(3)];
    const other = { ...item, editor: { ...editor, tools }, solver: { ...solver, constraints } };
    if (tools.length !== editor.tools.length) expect(() => load(other)).toThrow('constraintRefs.key');
    // The changed set has no sentence mapping. Check the board interface independently.
    expect(load({ ...other, constraintRefs: undefined }).programs[0].board).toBeUndefined();
  }
});

for (const { name, item, min, solution } of [
  { name: 'connected groups', item: roomTotal().records[0], min: 0, solution: [0, 0, 0, 1, 1, 1] },
  { name: 'tetrominoes', item: roomTotal(true).records[0], min: 0, solution: [1, 1, 1, 0, 1, 0] },
  { name: 'twin groups', item: twinRooms().records[0], min: 1, solution: [0, 1, 1, 1, 1, 0, 0, 0, 0] },
]) {
  it('allows independent marks on numbered room clues for ' + name, () => {
    const runtime = load(item);
    const [installed] = runtime.programs;
    expect(installed.board?.numberClues).toBeUndefined();
    expect(installed.board?.numeric).toMatchObject({ min, marks: ['?'], shadeable: true });
    const session = createProgramSession(installed, 'Totals', true);
    const state = session.store.getState();
    const initial = programRequest(installed, state, 'check');
    expect(initial.state.shade).toEqual(solution.map(() => null));
    expect(initial.puzzle).toEqual(item.boardSample);
    const view = solverBoard(state, installed);
    const prepared = prepareRuleBoard(installed, view.grid, view.problem);
    const answer = view.result(prepared.result({ status: 'unique', facts: { shade: solution } })).answer!;
    session.store.setState({ puzzle: { ...state.puzzle, answer } });
    const { session: opened } = readBoardFile(JSON.parse(writeBoardFile(session, 'play', runtime)), runtime, true);
    const actual = programRequest(opened.program, opened.store.getState(), 'judge');
    expect(actual.state.shade).toEqual(solution);
    expect(actual.puzzle).toEqual(initial.puzzle);
    expect(() => programInput({ ...installed, board: { ...installed.board!, numberClues: 'white' } })).toThrow();
    if (engine) {
      const reply = spawnSync(engine, ['request'], {
        input: JSON.stringify(prepared.request) + '\n', encoding: 'utf8', timeout: 10_000,
      });
      expect(reply.status).toBe(0);
      expect(JSON.parse(reply.stdout)).toEqual({ status: 'unique', facts: { shade: solution } });
    }
  });
}

it.runIf(!!engine)('distinguishes a forced solution from an open path with zero or multiple solutions', () => {
  for (const [borders, expected] of [
    [sample.borders, 'unique'], [[0, 0, 0, 0, 0, 1, 1], 'none'], [[0, 0, 0, 0, 1, 1, 0], 'multiple'],
  ] as const) {
    const [installed] = load({ ...record, boardSample: { ...sample, borders } }).programs;
    const { store } = createProgramSession(installed, 'Borders', true);
    const view = solverBoard(store.getState(), installed);
    const prepared = prepareRuleBoard(installed, view.grid, view.problem);
    expect(prepared.request.puzzle).toEqual({ ...sample, borders });
    const response = spawnSync(engine!, ['request'], {
      input: JSON.stringify(prepared.request) + '\n', encoding: 'utf8', timeout: 10_000,
    });
    expect(response.status).toBe(0);
    const data = JSON.parse(response.stdout);
    expect(data.status).toBe(expected);
    if (expected === 'unique') {
      const answer = view.result(prepared.result(data)).answer!;
      const state = store.getState();
      expect(programRequest(installed, { ...state, puzzle: { ...state.puzzle, answer } }, 'judge').state.shade)
        .toEqual([0, 1, 1, 0, 1, 0]);
    }
  }
});
