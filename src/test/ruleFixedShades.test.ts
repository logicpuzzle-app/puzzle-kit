import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { fixedRoomBranches, fixedShades } from '../../e2e/fixtures/fixed-shades';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { branchProgram, programInput } from '../rule-kit/branchExamples';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';

const engine = process.env.RULE_KIT_TEST_ENGINE;

it('uses the room-size and shape conditions for the installed relation on both branches', () => {
  const pack = fixedRoomBranches();
  const runtime = readRuleRuntime(pack, puzzleKitHost);
  const [base] = runtime.programs;
  expect(base.branchExamples).toHaveLength(2);
  const { nodes } = runtime.variantTrees[0];
  const boards = [
    { node: nodes[0], number: 2, condition: 'plus', shade: [1, 1, 1, 1, 0, 0, 1, 1, 0] },
    { node: nodes[1], number: 3, condition: 'double', shade: [
      1, 1, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 1,
    ] },
  ];
  for (const { node, number, condition, shade } of boards) {
    const program = branchProgram(base, node, number)!;
    expect(program.branch?.text.ja.join('')).toContain('同じマス数');
    expect(program.branch?.text.en.join(' ')).toContain('same size');
    expect(program.branch?.text.en.join(' ')).not.toContain('four consecutive');
    const session = createProgramSession(program, 'Rooms', true);
    const state = session.store.getState();
    const expected = { ...program.branch!.sample, variants: [condition] };
    const view = solverBoard(state, program);
    const prepared = prepareRuleBoard(program, view.grid, view.problem);
    expect(prepared.request.puzzle).toEqual(expected);
    const result = { status: 'unique', facts: { shade } };
    const answer = view.result(prepared.result(result)).answer!;
    session.store.setState({ puzzle: { ...state.puzzle, answer } });
    const file = JSON.parse(writeBoardFile(session, 'play', runtime));
    const copy = readBoardFile(file, runtime, false).session;
    const submit = programRequest(copy.program, copy.store.getState(), 'judge');
    expect(submit.puzzle).toEqual(expected);
    expect(submit.state.shade).toEqual(shade);
    const other = condition === 'plus' ? 'double' : 'plus';
    expect(() => readBoardFile({ ...file, branch: { number, condition: other } }, runtime, true)).toThrow();
    expect(() => programInput({ ...program, branch: { ...program.branch!, condition: other } })).toThrow();
    if (engine) {
      const baseRequest = { ...prepared.request, puzzle: program.branch!.sample };
      const reply = spawnSync(engine, ['request'], {
        input: [baseRequest, prepared.request, submit].map(r => JSON.stringify(r)).join('\n') + '\n',
        encoding: 'utf8', timeout: 10_000,
      });
      expect(reply.status).toBe(0);
      expect(reply.stdout.trim().split('\n').map(row => JSON.parse(row))).toMatchObject([
        { status: condition === 'plus' ? 'none' : 'multiple' }, result, { solved: true },
      ]);
    }
  }
  expect(programInput(base).variants).toBeUndefined();
});

it('rejects a branch if the installed relation does not support the condition', () => {
  const pack = fixedRoomBranches();
  const [record] = pack.records;
  const [one, two] = record.variantSamples;
  for (const condition of ['hex', 'cell-to-block', 'adjacent-ortho', 'constructor']) {
    const records = [{ ...record, variantSamples: [one, { ...two, condition }] }];
    const [base] = readRuleRuntime({ ...pack, records }, puzzleKitHost).programs;
    expect(base.board).toBeDefined();
    expect(base.branchExamples).toBeUndefined();
  }
});

for (const rooms of [false, true]) {
  const name = rooms ? 'room boundaries and black circles' : 'white and black circles';
  const pack = fixedShades(rooms);
  const [record] = pack.records;
  const { editor, solver, boardSample } = record;
  const runtime = readRuleRuntime(pack, puzzleKitHost);
  const [program] = runtime.programs;
  const load = (record: unknown) => readRuleRuntime({ ...pack, records: [record] }, puzzleKitHost).programs[0].board;

  it('requires the complete input contract for ' + name, () => {
    expect(program.board).toMatchObject({ fixed: rooms ? ['black'] : ['white', 'black'], region: rooms, sample: boardSample });
    expect(program.board?.numeric).toBeUndefined();
    const { constraints } = solver;
    const other = fixedShades(!rooms).records[0].solver.constraints.at(-1);
    expect(load({ ...record, solver: { ...solver, constraints: [...constraints.slice(0, -1), other] } })).toBeUndefined();
    expect(load({ ...record, editor: { ...editor, tools: [...editor.tools].reverse() } })).toBeUndefined();
    expect(load({ ...record, editor: { ...editor, profile: rooms ? {} : { regions: true } } })).toBeUndefined();
    for (const invalid of [1, 'question', 'sea', 'gray', 'unused', ...(rooms ? ['white'] : [])]) {
      const cells = [invalid, ...boardSample.cells.slice(1)];
      expect(load({ ...record, boardSample: { ...boardSample, cells } })).toBeUndefined();
    }
    expect(load({ ...record, boardSample: { ...boardSample, borders: Array(rooms ? 11 : 12).fill(0) } })).toBeUndefined();
    expect(() => programInput({ ...program, board: { ...program.board!, fixed: [] } })).toThrow();
  });

  it('checks and saves only player marks alongside ' + name, () => {
    const session = createProgramSession(program, name, true);
    const { store } = session;
    const state = store.getState();
    const view = solverBoard(state, program);
    const prepared = prepareRuleBoard(program, view.grid, view.problem);
    const check = programRequest(program, state, 'check');
    expect(check.puzzle).toEqual(boardSample);
    expect(check.state.shade).toEqual(boardSample.cells.map(cell => cell === null ? null : Number(cell === 'black')));
    const shade = rooms ? [1, 1, 1, 1, 0, 0, 1, 1, 0] : [1, 1, 1, 1, 0, 1, 1, 1, 1];
    const result = { status: 'unique', facts: { shade } };
    const answer = view.result(prepared.result(result)).answer!;
    expect(Object.keys(answer.surfaces)).toHaveLength(rooms ? 0 : 4);
    const puzzle = { ...state.puzzle, answer };
    store.setState({ puzzle });
    const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
    const { session: opened } = readBoardFile(saved, runtime, false);
    const submit = programRequest(opened.program, opened.store.getState(), 'judge');
    expect(submit.state.shade).toEqual(shade);
    expect(submit.puzzle).toEqual(check.puzzle);
    if (engine) {
      const reply = spawnSync(engine, ['request'], {
        input: [prepared.request, check, submit].map(r => JSON.stringify(r)).join('\n') + '\n',
        encoding: 'utf8', timeout: 10_000,
      });
      expect(reply.status).toBe(0);
      const values = reply.stdout.trim().split('\n').map(row => JSON.parse(row));
      expect(values).toMatchObject([result, { ok: true }, { solved: true }]);
    }
  });

  it('rejects stale, duplicate, misplaced and overlapping marks on ' + name, () => {
    const { store } = createProgramSession(program, name, true);
    const state = store.getState();
    const { problem, answer } = state.puzzle;
    const [a, b] = Object.values(problem.symbols);
    const before = programRequest(program, state, 'check');
    const readWith = (patch: Partial<typeof a>) => {
      const symbols = { ...problem.symbols, [a.id]: { ...a, ...patch } };
      return () => programRequest(program, { ...state, puzzle: { ...state.puzzle, problem: { ...problem, symbols } } }, 'check');
    };
    expect(readWith({ cellId: 'cell-99-99' })).toThrow();
    expect(readWith({ cellId: b.cellId })).toThrow();
    expect(readWith({ pointType: 'vertex' })).toThrow();
    expect(readWith({ layer: 'answer' })).toThrow();
    for (const { cellId } of Object.values(problem.symbols)) {
      expect(state.addSurface({ cellId, layer: 'answer', color: '#000000' })).toBe('');
      const surfaces = { extra: { id: 'extra', cellId, layer: 'answer' as const, color: '#000000' } };
      const puzzle = { problem, answer: { ...answer, surfaces } };
      expect(() => programRequest(program, { ...state, puzzle }, 'check')).toThrow();
    }
    expect(programRequest(program, store.getState(), 'check')).toEqual(before);
  });
}
