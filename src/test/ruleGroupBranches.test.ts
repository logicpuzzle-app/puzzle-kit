import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { groupBranches } from '../../e2e/fixtures/number-shading';
import { lattice } from '../constraints/helpers/lattice';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { branchProgram, programInput } from '../rule-kit/branchExamples';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';

const source = groupBranches();
const runtime = readRuleRuntime(source, puzzleKitHost);
const [base] = runtime.programs;
const [first, second] = runtime.variantTrees[0].nodes;
const groups = branchProgram(base, first, 2)!;
const mixed = branchProgram(base, second, 3)!;

it('binds each public number to the exact installed branch and a complete replacement reading', () => {
  expect(groups.branch?.text.en.join(' ')).toContain('only once');
  expect(mixed.branch?.text.ja.join('')).toContain('丸ごと');
  expect(groups.branch?.text.en.join(' ')).not.toContain('total area');
  expect(branchProgram(base, first, 3)).toBeUndefined();
  expect(branchProgram(base, { ...second, examples: [2] }, 2)).toBeUndefined();
  const [record] = source.records;
  const [a, b] = record.variantSamples;
  for (const wrong of [{ ...a, condition: 'double' }, { ...a, nodeId: b.nodeId },
    { ...a, sample: { ...a.sample, bounds: [] } }, { ...a, number: 1 }]) {
    const data = { ...source, records: [{ ...record, variantSamples: [wrong, b] }] };
    expect(readRuleRuntime(data, puzzleKitHost).programs[0].branchExamples).toBeUndefined();
  }
  for (const program of [groups, mixed]) {
    const session = createProgramSession(program, 'Example', true);
    const input = () => programRequest(program, session.store.getState(), 'check').puzzle;
    const branch = program.branch!;
    const expected = { ...branch.sample, variants: [branch.condition] };
    expect(input()).toEqual(expected);
    const [number] = Object.values(session.store.getState().puzzle.problem.numbers);
    session.store.getState().updateNumber(number.id, '2');
    expect(input().cells[4]).toBe(2);
    session.store.getState().undo();
    expect(input()).toEqual(expected);
    const data = JSON.parse(writeBoardFile(session, 'play', runtime));
    const restored = readBoardFile(data, runtime, true).session;
    expect(programRequest(restored.program, restored.store.getState(), 'check').puzzle).toEqual(expected);
    expect(() => readBoardFile({ ...data, branch: { ...data.branch, number: 5 - branch.number } }, runtime, true)).toThrow();
    expect(() => programInput({ ...program, branch: { ...branch, number: 5 - branch.number } })).toThrow();
  }
  expect(programInput(base).variants).toBeUndefined();
});

const cli = process.env.RULE_KIT_TEST_ENGINE;
it.runIf(!!cli)('counts a single connected group touching two sides only once, or its entire area', () => {
  for (const [program, value, solved] of [
    [base, 1, false], [base, 3, true], [groups, 1, true], [groups, 2, false], [groups, 3, false],
    [mixed, 1, true], [mixed, 2, false], [mixed, 3, true],
  ] as const) {
    const { store } = createProgramSession(program, 'Groups', true);
    const state = store.getState();
    const [number] = Object.values(state.puzzle.problem.numbers);
    state.updateNumber(number.id, String(value));
    const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!;
    for (const [r, c] of [[0, 0], [0, 1], [1, 0]]) {
      state.addSurface({ cellId: board.cell(r, c)!.id, layer: 'answer', color: '#000000' });
    }
    const request = programRequest(program, store.getState(), 'judge');
    expect(request.state.shade).toEqual([1, 1, 0, 1, 0, 0, 0, 0, 0]);
    const result = spawnSync(cli!, ['request'], { input: JSON.stringify(request) + '\n', encoding: 'utf8', timeout: 10000 });
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ solved });
  }
});
