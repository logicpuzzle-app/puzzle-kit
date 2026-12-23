import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { roomPack, roomProgram, roomVariants } from '../../e2e/fixtures/room-relations';
import { attachRuntime, filters, importRows } from '../rules/database';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { boardPlan } from '../rule-kit/boardPlan';
import { branchProgram, programInput } from '../rule-kit/branchExamples';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';

const record = roomProgram();
const sample = record.boardSample;
const load = (item: unknown = record) => readRuleRuntime(roomPack(item), puzzleKitHost);
const runtime = load();
const [program] = runtime.programs;

it('requires the exact installed room interface, program and a lossless example', () => {
  expect(boardPlan(program.constraints, sample)).toBeUndefined();
  expect(program.board).toMatchObject({ answer: 'shade', region: true, sample, relation: 'lots::Lots' });
  for (const profile of [null, {}, { regions: false }, { regions: true, topology: 'square-diagonal' }]) {
    expect(load({ ...record, editor: { ...record.editor, profile } }).programs[0].board).toBeUndefined();
  }
  const extra = [
    { type: 'action', action: 'shade' }, { type: 'relation', operator: 'another' },
    { type: 'count', layer: 'shade', min: 1, max: 2 },
  ];
  for (const clause of extra) {
    const solver = { ...record.solver, constraints: [...record.solver.constraints, clause] };
    expect(load({ ...record, solver }).programs[0].board).toBeUndefined();
  }
  for (const boardSample of [undefined, { ...sample, cells: [null, 1, null, null] }, { ...sample, variants: [] },
    { ...sample, w: 1 }, { ...sample, borders: [0, 0, 0] }, { ...sample, borders: [0, 1, 2, 0] }]) {
    expect(load({ ...record, boardSample }).programs[0].board).toBeUndefined();
  }
  const classic = roomProgram('lits::Lits::Classic');
  expect(load(classic).programs[0].board).toBeUndefined();
});

it('preserves the exact operator through rename and reorder and ignores imported profiles and examples', () => {
  const rows = importRows({ ...record, name: 'New name', id: 'renamed', boardSample: { ...sample, borders: [1, 1, 1, 1] },
    solver: { ...record.solver, genre: 'renamed', constraints: [...record.solver.constraints].reverse() } });
  expect(rows[0].board).toBeUndefined();
  const [row] = attachRuntime({ rows, source: 'file' }, runtime).rows;
  expect(row.program).toBe(program);
  expect(row.binding).toBeNull();
  expect(row.board?.sample).toEqual(sample);
  expect(filters.builtin(row)).toBe(true);
  const unknown = importRows(roomProgram('other::Lots'));
  const [unbound] = attachRuntime({ rows: unknown, source: 'file' }, runtime).rows;
  expect(unbound.program).toBeUndefined();
  expect(unbound.board).toBeUndefined();
  expect(() => programInput({ ...program, constraints: load(roomProgram('changed')).programs[0].constraints })).toThrow();
  expect(() => programInput({ ...program, constraints: [...program.constraints, { type: 'action', action: 'shade' }] })).toThrow();
});

it('reopens borders and player ink only against the matching installed relation', () => {
  const item = { ...record, boardSample: { ...sample, borders: [1, 1, 0, 0] } };
  const pack = load(item);
  const session = createProgramSession(pack.programs[0], 'Demo', true);
  const store = session.store;
  const first = store.getState();
  expect(programRequest(program, first, 'check').puzzle).toEqual(item.boardSample);
  expect(programRequest(program, first, 'check').state.shade).toEqual([null, null, null, null]);
  expect(programRequest(program, first, 'judge').state.shade).toEqual([0, 0, 0, 0]);
  expect(() => programRequest(program.constraints, first, 'check')).toThrow();
  const [divider] = Object.values(first.puzzle.problem.lines);
  first.removeLine(divider.id);
  expect(programRequest(program, store.getState(), 'check').puzzle.borders?.filter(Boolean)).toHaveLength(1);
  store.getState().undo();
  const file = JSON.parse(writeBoardFile(session, 'play', pack));
  const opened = readBoardFile(file, runtime, true).session;
  expect(programRequest(opened.program, opened.store.getState(), 'check').puzzle).toEqual(item.boardSample);
  expect(opened.store.getState().puzzle.problem.lines).toEqual(first.puzzle.problem.lines);
  expect(() => readBoardFile(file, load(roomProgram('other::Lots')), true)).toThrow();
  expect(() => readBoardFile({ ...file, branch: { condition: 'full', number: 1 } }, runtime, true)).toThrow();
});

const backend = process.env.RULE_KIT_TEST_ENGINE;
it('retains room conditions through undo and native save without changing the base program', () => {
  const data = roomVariants();
  const pack = readRuleRuntime(data, puzzleKitHost);
  const [base] = pack.programs;
  const [first, second] = pack.variantTrees[0].nodes;
  const plus = branchProgram(base, first, 2)!;
  const double = branchProgram(base, second, 3)!;
  expect(plus.branch?.text.en.join(' ')).toContain('leave the room empty');
  expect(double.branch?.text.ja.join('')).toContain('かたまりを2つ');
  expect(branchProgram(base, first, 3)).toBeUndefined();
  expect(programInput(base).variants).toBeUndefined();
  for (const current of [plus, double]) {
    const session = createProgramSession(current, 'Test', true);
    const state = session.store.getState();
    const branch = current.branch!;
    const expected = { ...branch.sample, variants: [branch.condition] };
    const view = solverBoard(state);
    expect(prepareRuleBoard(current, view.grid, view.problem).request.puzzle).toEqual(expected);
    state.removeLine(Object.values(state.puzzle.problem.lines)[0].id);
    expect(programRequest(current, session.store.getState(), 'check').puzzle.variants).toEqual([branch.condition]);
    state.undo();
    const file = JSON.parse(writeBoardFile(session, 'edit', pack));
    const copy = readBoardFile(file, pack, false).session;
    expect(programRequest(copy.program, copy.store.getState(), 'judge').puzzle).toEqual(expected);
    expect(() => readBoardFile({ ...file, branch: { ...file.branch, number: 1 } }, pack, true)).toThrow();
    expect(() => programInput({ ...current, branch: { ...branch, condition: 'full' } })).toThrow();
    expect(() => programInput({ ...current, board: undefined })).toThrow();
  }
  const [source] = data.records;
  const other = roomProgram('lits::Lits::Norino');
  const changed = readRuleRuntime({ ...data, records: [{ ...source, solver: other.solver }] }, puzzleKitHost);
  expect(changed.programs[0].board).toBeDefined();
  expect(changed.programs[0].branchExamples).toBeUndefined();
});

it.runIf(!!backend)('sends the unchanged relation for identical rooms with different solution sets', () => {
  const run = (request: unknown) => {
    const res = spawnSync(backend!, ['request'], { input: JSON.stringify(request) + '\n', encoding: 'utf8', timeout: 10000 });
    expect(res.status, res.error?.message ?? res.stderr).toBe(0);
    return JSON.parse(res.stdout);
  };
  for (const [operator, status] of [['lots::Lots', 'unique'], ['lits::Lits::Norino', 'none'], ['island_chains::Kind::Disco', 'none']]) {
    const pack = load(roomProgram(operator));
    const [installed] = pack.programs;
    const session = createProgramSession(installed, 'Demo', true);
    const state = session.store.getState();
    const view = solverBoard(state);
    const { request, result } = prepareRuleBoard(installed, view.grid, view.problem);
    expect(request.constraints).toEqual(installed.constraints);
    expect(request.puzzle).toEqual(sample);
    const response = run(request);
    expect(response.status).toBe(status);
    if (status === 'unique') {
      const answer = view.result(result(response)).answer!;
      session.store.setState({ puzzle: { ...state.puzzle, answer } });
      const saved = writeBoardFile(session, 'play', pack);
      const restored = readBoardFile(JSON.parse(saved), pack, false).session;
      const submit = programRequest(restored.program, restored.store.getState(), 'judge');
      expect(submit.state.shade).toEqual([1, 1, 1, 1]);
      expect(run(submit)).toEqual({ solved: true });
    }
  }
});
