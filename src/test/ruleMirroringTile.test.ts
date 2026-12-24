import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { mirroringTile } from '../../e2e/fixtures/mirroring-tile';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';

const pack = mirroringTile();
const [record] = pack.records;
const runtime = readRuleRuntime(pack, puzzleKitHost);
const [program] = runtime.programs;
const sample = record.boardSample;

it('uses positive numbers and solid circles as distinct clues on black cells', () => {
  expect(program.board).toMatchObject({ fixed: ['black'], numberClues: 'black', region: false,
    numeric: { min: 1, marks: [], clueFrame: 'black' }, sample });
  for (const invalid of [0, -1, 1.5, 'question', 'white', 'sea', 'gray']) {
    const cells = [...sample.cells.slice(0, -1), invalid];
    const input = { ...pack, records: [{ ...record, boardSample: { ...sample, cells } }] };
    expect(readRuleRuntime(input, puzzleKitHost).programs[0].board).toBeUndefined();
  }
});

it('keeps repeated size clues and their rotated partner on the problem layer after solving', () => {
  const session = createProgramSession(program, 'Tiles', true);
  const state = session.store.getState();
  const { problem } = state.puzzle;
  const numbers = Object.values(problem.numbers);
  const [circle] = Object.values(problem.symbols);
  expect(numbers).toHaveLength(3);
  expect(circle.symbolType).toBe('circle-filled');
  const initial = programRequest(program, state, 'check');
  expect(initial.puzzle).toEqual(sample);
  expect(initial.state.shade).toEqual(sample.cells.map(v => v === null ? null : 1));
  for (const { cellId } of [...numbers, circle])
    expect(state.addSurface({ layer: 'answer', cellId, color: '#000000' })).toBe('');
  for (const cellId of [numbers[0].cellId, 'unresolved-cell']) {
    const symbols = { [circle.id]: { ...circle, cellId } };
    const puzzle = { ...state.puzzle, problem: { ...problem, symbols } };
    expect(() => programRequest(program, { ...state, puzzle }, 'check')).toThrow();
  }

  const view = solverBoard(state, program);
  const prepared = prepareRuleBoard(program, view.grid, view.problem);
  const shade = [1, 1, 0, 0, 0, 1, 0, 0, 1];
  const result = { status: 'unique', facts: { shade } };
  const answer = view.result(prepared.result(result)).answer!;
  expect(answer.surfaces).toEqual({});
  const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
  const copy = readBoardFile(saved, runtime, false).session;
  const submit = programRequest(copy.program, copy.store.getState(), 'judge');
  expect(submit.puzzle).toEqual(sample);
  expect(submit.state.shade).toEqual(shade);
  const engine = process.env.RULE_KIT_TEST_ENGINE;
  if (engine) {
    const cells = sample.cells.slice();
    cells[5] = 1;
    const bad = { ...prepared.request, puzzle: { ...sample, cells } };
    const reply = spawnSync(engine, ['request'], {
      input: [prepared.request, initial, submit, bad].map(r => JSON.stringify(r)).join('\n') + '\n',
      encoding: 'utf8', timeout: 10_000,
    });
    expect(reply.status).toBe(0);
    expect(reply.stdout.trim().split('\n').map(row => JSON.parse(row)))
      .toMatchObject([result, { ok: true }, { solved: true }, { status: 'none' }]);
  }
});
