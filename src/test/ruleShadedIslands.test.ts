import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { shadedIslands } from '../../e2e/fixtures/shaded-islands';
import { lattice } from '../constraints/helpers/lattice';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { fixedAppearance } from '../rule-kit/boardPlan';
import { programInput } from '../rule-kit/branchExamples';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';

const pack = shadedIslands();
const [record] = pack.records;
const load = (item: unknown) => readRuleRuntime({ ...pack, records: [item] }, puzzleKitHost);
const runtime = load(record);
const [program] = runtime.programs;
const engine = process.env.RULE_KIT_TEST_ENGINE;

it('accepts only positive numbers and given black cells for this pair of readings', () => {
  const { editor, boardSample } = record;
  expect(program.board).toMatchObject({ numberClues: 'black', fixed: ['sea'], region: false,
    numeric: { min: 1, marks: [], clueFrame: 'black' }, sample: boardSample });
  for (const invalid of [0, 'question', 'black', 'white', 'gray', 'unused']) {
    const cells = [invalid, ...boardSample.cells.slice(1)];
    expect(load({ ...record, boardSample: { ...boardSample, cells } }).programs[0].board).toBeUndefined();
  }
  expect(load({ ...record, boardSample: { ...boardSample, borders: Array(12).fill(0) } }).programs[0].board)
    .toBeUndefined();
  expect(load({ ...record, editor: { ...editor, profile: { regions: true } } }).programs[0].board).toBeUndefined();
  expect(() => programInput({ ...program, board: { ...program.board!, fixed: [] } })).toThrow();
});

it('updates givens atomically and keeps the old board intact on a conflicting or stale clue', () => {
  const session = createProgramSession(program, 'Islands', true);
  const { store } = session;
  const state = store.getState();
  const read = () => programRequest(program, store.getState(), 'check');
  const before = read();
  expect(before.state.shade).toEqual([1, null, null, null, null, 1, null, null, null]);
  const { problem } = state.puzzle;
  const [number] = Object.values(problem.numbers);
  const [given] = Object.values(problem.surfaces);
  for (const cellId of [number.cellId, given.cellId]) {
    expect(state.addSurface({ cellId, layer: 'answer', color: '#000000' })).toBe('');
  }
  expect(read()).toEqual(before);
  const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!;
  const stale = 'cell-99-99';
  expect(board.cells.has(stale)).toBe(false);
  for (const cellId of [number.cellId, stale]) {
    const surfaces = { [given.id]: { ...given, cellId } };
    const puzzle = { ...state.puzzle, problem: { ...problem, surfaces } };
    expect(() => programRequest(program, { ...state, puzzle }, 'check'), cellId).toThrow();
  }
  expect(read()).toEqual(before);
  state.addSurface({ cellId: number.cellId, layer: 'problem', color: fixedAppearance('sea').color });
  const edit = read();
  expect(edit.puzzle.cells).toEqual(['sea', null, null, null, null, 'sea', null, null, null]);
  expect(edit.state).toEqual(before.state);
  state.undo();
  expect(read()).toEqual(before);
  state.redo();
  const { session: opened } = readBoardFile(JSON.parse(writeBoardFile(session, 'edit', runtime)), runtime, false);
  expect(programRequest(opened.program, opened.store.getState(), 'check')).toEqual(edit);
});

for (const [corner, complete, shade] of [
  [true, false, [1, 0, 0, 0, 0, 1, 1, 0, 0]],
  [false, false, [1, 0, 0, 0, 1, 1, 0, 0, 0]],
  [true, true, [1, 0, 0, 0, 1, 0, 0, 0, 0]],
] as const) {
  const name = complete ? 'a complete set of givens' : corner ? 'corner adjacency' : 'side adjacency';
  it('restores only player marks for ' + name, () => {
    const source = readRuleRuntime(shadedIslands(corner, complete), puzzleKitHost);
    const [installed] = source.programs;
    const session = createProgramSession(installed, name, true);
    const { store } = session;
    const state = store.getState();
    const view = solverBoard(state, installed);
    const prepared = prepareRuleBoard(installed, view.grid, view.problem);
    const result = { status: 'unique', facts: { shade } };
    const answer = view.result(prepared.result(result)).answer!;
    expect(Object.keys(answer.surfaces)).toHaveLength(complete ? 0 : 1);
    const empty = programRequest(installed, state, 'judge');
    store.setState({ puzzle: { ...state.puzzle, answer } });
    const { session: opened } = readBoardFile(JSON.parse(writeBoardFile(session, 'play', source)), source, true);
    const submit = programRequest(opened.program, opened.store.getState(), 'judge');
    expect(submit.state.shade).toEqual(shade);
    expect(submit.puzzle).toEqual(prepared.request.puzzle);
    const more = shade.map((value, i) => i === 1 ? 1 : value);
    const extra = view.result(prepared.result({ status: 'unique', facts: { shade: more } })).answer!;
    const wrong = { ...state, puzzle: { ...state.puzzle, answer: extra } };
    const requests = [prepared.request, empty, submit, programRequest(installed, wrong, 'check'),
      programRequest(installed, wrong, 'judge')];
    if (engine) {
      const reply = spawnSync(engine, ['request'], {
        input: requests.map(r => JSON.stringify(r)).join('\n') + '\n', encoding: 'utf8', timeout: 10_000,
      });
      expect(reply.status).toBe(0);
      const values = reply.stdout.trim().split('\n').map(r => JSON.parse(r));
      expect(values).toMatchObject([result, { solved: complete }, { solved: true }, { ok: false }, { solved: false }]);
    }
  });
}
