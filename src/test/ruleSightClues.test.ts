import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { sightBranch } from '../../e2e/fixtures/number-shading';
import { lattice } from '../constraints/helpers/lattice';
import { createEmptyElements } from '../store/slices/elements/state';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { branchProgram, programInput } from '../rule-kit/branchExamples';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import type { NumberElement } from '../types';

const source = sightBranch();
const runtime = readRuleRuntime(source, puzzleKitHost);
const [base] = runtime.programs;
const [node] = runtime.variantTrees[0].nodes;
const program = branchProgram(base, node, 2)!;
const [record] = source.records;
const [example] = record.variantSamples;
const { sample } = example;
const expected = { ...sample, variants: ['kurodoko'] };
const solution = [1, 0, 1, 0, 0, 0, 0, 0, 0];

it('enables the second number only for a complete, matching sight branch', () => {
  expect(base.board?.numeric?.sight).toBeUndefined();
  expect(program.board?.numeric?.sight).toBe(true);
  expect(() => programInput({ ...program, board: base.board })).toThrow();
  const [a] = sample.bounds;
  for (const bounds of [null, {}, undefined, [], [a, a], [{ ...a, extra: 1 }], [null], ...[-1, 1.2, '1', 9]
    .map(cell => [{ ...a, cell }]), ...[0, 10, 2.5, '3'].map(value => [{ ...a, value }])]) {
    const variantSamples = [{ ...example, sample: { ...sample, bounds } }];
    const data = { ...source, records: [{ ...record, variantSamples }] };
    expect(readRuleRuntime(data, puzzleKitHost).programs[0].branchExamples).toBeUndefined();
  }
});

it('keeps the circle, its corner, and stand-alone sight cells white without changing the provider cells', () => {
  const session = createProgramSession(program, 'Sight', true);
  const { store } = session;
  const request = () => programRequest(program, store.getState(), 'check');
  expect(request().puzzle).toEqual(expected);
  expect(request().state.shade).toEqual([null, 0, null, null, 0, null, null, 0, null]);
  const state = store.getState();
  const numbers = Object.values(state.puzzle.problem.numbers);
  const center = numbers.find(n => n.position === 'center')!;
  const sight = numbers.find(n => n.position === 'corner' && n.cellId === center.cellId)!;
  for (const n of numbers) {
    expect(state.addSurface({ cellId: n.cellId, layer: 'answer', color: '#000000' })).toBe('');
  }
  for (const value of ['?', '0', '01', '-1', '10']) state.updateNumber(sight.id, value);
  expect(request().puzzle).toEqual(expected);
  state.updateNumber(sight.id, '4');
  expect(request().puzzle.cells).toEqual(sample.cells);
  expect(request().puzzle.bounds?.[1]).toEqual({ cell: 4, value: 4 });
  state.undo();
  state.removeNumber(center.id);
  expect(request().puzzle.cells[4]).toBeNull();
  expect(request().state.shade?.[4]).toBe(0);
  expect(request().puzzle.bounds).toEqual(sample.bounds);
  state.undo();
  state.removeNumber(sight.id);
  expect(request().puzzle.cells[4]).toBe(0);
  expect(request().puzzle.bounds).toEqual([sample.bounds[0], sample.bounds[2]]);
  state.undo();
  expect(request().puzzle).toEqual(expected);

  const data = JSON.parse(writeBoardFile(session, 'edit', runtime));
  const problem = data.board.state.problem;
  problem.numbers = Object.fromEntries(Object.entries(problem.numbers).reverse());
  const restored = readBoardFile(data, runtime, false).session;
  expect(programRequest(restored.program, restored.store.getState(), 'check')).toEqual(request());
  expect(() => readBoardFile({ ...data, branch: null }, runtime, false)).toThrow();
  const saved = problem.numbers[sight.id];
  for (const change of [{ cellId: 'cell-999-0' }, { sightOrder: 0 }, { sightOrder: -1 }, { sightOrder: undefined },
    { cornerIndex: 0 }, { position: 'side' }, { value: '?' }]) {
    problem.numbers[sight.id] = { ...saved, ...change };
    expect(() => readBoardFile(data, runtime, false)).toThrow();
  }
  const view = solverBoard(state, program);
  const prepared = prepareRuleBoard(program, view.grid, view.problem);
  const result = (shade: number[]) => prepared.result({ status: 'unique', facts: { shade } });
  expect(() => result(solution)).not.toThrow();
  for (const { cell } of sample.bounds)
    expect(() => result(solution.map((n, i) => i === cell ? 1 : n))).toThrow();
});

it('reserves the selected cell and rolls back the answer and corner together', () => {
  const { store } = createProgramSession(program, 'Sight', true);
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!;
  const cellId = b.cell(0, 0)!.id;
  const ink = state.addSurface({ cellId, layer: 'answer', color: '#000000' });
  expect(ink).toBeTruthy();
  const clue = { layer: 'problem', position: 'corner', cornerIndex: 1, color: '#000000', size: 'small', value: '3', cellId } as const;
  for (const change of [{ cellId: 'cell-99-0' }, { value: '?' }, { value: '0' }, { cornerIndex: 0 }, { sightOrder: 9 }])
    expect(state.addNumber({ ...clue, ...change })).toBe('');
  const id = state.addNumber(clue);
  expect(id).toBeTruthy();
  expect(state.addNumber(clue)).toBe('');
  const request = () => programRequest(program, store.getState(), 'check');
  expect(request().state.shade?.[0]).toBe(0);
  expect(request().puzzle.bounds).toEqual([...sample.bounds, { cell: 0, value: 3 }]);
  state.undo();
  expect(request().state.shade?.[0]).toBe(1);
  expect(request().puzzle).toEqual(expected);
  state.redo();
  expect(store.getState().puzzle.problem.numbers[id].sightOrder).toBe(3);
  state.addNumber({ ...clue, position: 'center', value: '?' });
  expect(request().puzzle.cells[0]).toBe('question');
  expect(request().puzzle.bounds).toHaveLength(4);
});

it('binds the corner to the current cell even when a vertex uses the same ID or the cell moves', () => {
  const { store } = createProgramSession(program, 'Sight');
  function read(file: string, cellId: string) {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const { grid, useTopology, topology } = store.getState();
    const problem = createEmptyElements(), answer = createEmptyElements();
    const state = { grid, useTopology, topology, currentSchemaId: null, puzzle: { problem, answer } };
    const corner: NumberElement = { id: 'annotation', cellId, value: '2', layer: 'problem', position: 'corner',
      size: 'small', color: '#000000', cornerIndex: 1, sightOrder: 0 };
    problem.numbers[corner.id] = corner;
    const request = () => programRequest(program, state, 'check');
    const { bounds } = request().puzzle;
    for (const id of ['cell-1-1', 'vertex-99-99']) {
      problem.numbers[corner.id] = { ...corner, cellId: id };
      expect(request).toThrow();
    }
    problem.numbers[corner.id] = corner;
    problem.numbers.duplicate = { ...corner, id: 'duplicate', sightOrder: 1 };
    expect(request).toThrow();
    delete problem.numbers.duplicate;
    answer.surfaces.ink = { id: 'ink', cellId, color: '#000000', layer: 'answer' };
    expect(request).toThrow();
    return bounds;
  }
  const input = JSON.stringify(opaque);
  expect(read(input, 'a|b')).toEqual([{ cell: 0, value: 2 }]);
  expect(read(input.replaceAll('"a|b"', '"001"'), '001')).toEqual([{ cell: 0, value: 2 }]);
  const moved = input.replaceAll('"a|b"', '"retired"').replaceAll('"A"', '"a|b"');
  expect(read(moved, 'a|b')).toEqual([{ cell: 2, value: 2 }]);
});

const cli = process.env.RULE_KIT_TEST_ENGINE;
it.runIf(!!cli)('checks both numbers on one cell against the installed predicate', () => {
  const { store } = createProgramSession(program, 'Sight', true);
  const state = store.getState();
  const [sight] = Object.values(state.puzzle.problem.numbers).filter(n => n.sightOrder === 1);
  for (const value of ['5', '4']) {
    state.updateNumber(sight.id, value);
    const { puzzle, constraints } = programRequest(program, store.getState(), 'check');
    const result = spawnSync(cli!, ['request'], { input: JSON.stringify({ op: 'analyze', puzzle, constraints }) + '\n', encoding: 'utf8' });
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual(value === '5' ? { status: 'unique', facts: { shade: solution } } :
      { status: 'none', facts: {} });
  }
});
