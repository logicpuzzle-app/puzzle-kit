import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { numberRooms } from '../../e2e/fixtures/number-rooms';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { lattice } from '../constraints/helpers/lattice';
import { inputDomain } from '../constraints/helpers/numberDomain';
import { programInput } from '../rule-kit/branchExamples';
import { readBoardFile, writeBoardFile } from '../rule-kit/boardFile';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { createEmptyElements } from '../store/slices/elements/state';

const pack = numberRooms();
const [record] = pack.records;
const load = (row: unknown) => readRuleRuntime({ ...pack, records: [row] }, puzzleKitHost);
const [program] = load(record).programs;
const digit = { layer: 'answer', position: 'center', color: '#1155aa', size: 'large' } as const;

it('requires the installed room interface, the value layer and a representable preview', () => {
  const { boardSample, editor, solver } = record;
  expect(program.board).toMatchObject({ answer: 'number', region: true, fixed: ['unused'],
    numberClues: 'fixed', sample: boardSample });
  const constraints = [...solver.constraints].reverse();
  expect(load({ ...record, name: 'Another', solver: { ...solver, constraints } }).programs[0].board).toEqual(program.board);
  const other = (operator: string) => ({ ...solver, constraints: [
    ...solver.constraints.slice(0, -1), { type: 'relation', operator },
  ] });
  const shade = { ...solver, constraints: solver.constraints.map(c => c.type === 'output' ? { ...c, layer: 'shade' } : c) };
  for (const invalid of [
    { solver: other('number_rooms::Numbers::Unknown') }, { solver: other('number_rooms::Numbers::NumberCity') },
    { editor: { ...editor, profile: {} } }, { editor: { ...editor, profile: { regions: true, topology: 'hex' } } },
    { solver: shade, player: { layers: ['shade'] } },
    { solver: { ...solver, constraints: [...solver.constraints, { type: 'action', action: 'cellValue' }] } },
    { boardSample: { ...boardSample, borders: boardSample.borders.slice(1) } },
    ...[0, 3, -1, 'question', '2'].map(v => ({ boardSample: { ...boardSample, cells: [v, ...boardSample.cells.slice(1)] } })),
  ]) expect(load({ ...record, ...invalid }).programs[0].board).toBeUndefined();
  expect(() => programInput({ ...program, board: { ...program.board!, fixed: [] } })).toThrow();
});

for (const kind of ['Cojun', 'Ripple', 'Meander'] as const) {
  it('keeps unused cells separate from missing answers in ' + kind, () => {
    const [row] = numberRooms(kind).records;
    const runtime = load(row);
    const [installed] = runtime.programs;
    const session = createProgramSession(installed, kind, true);
    const state = session.store.getState();
    const snapshot = programRequest(installed, state, 'check');
    expect(snapshot.puzzle).toEqual(row.boardSample);
    expect(snapshot.state.value).toEqual([2, 0, kind === 'Cojun' ? null : 1, null, 0, null]);
    expect(programRequest(installed, state, 'judge').state.value).toEqual(snapshot.state.value!.map(n => n ?? 0));
    const view = solverBoard(state, installed);
    const prepared = prepareRuleBoard(installed, view.grid, view.problem);
    expect(prepared.limits).toEqual([2, 0, 2, 2, 0, 2]);
    const value = kind === 'Cojun' ? [2, 0, 2, 1, 0, 1] : [2, 0, 1, 1, 0, 2];
    const response = { status: 'unique', facts: { value } };
    const engine = process.env.RULE_KIT_TEST_ENGINE;
    if (engine) {
      const result = spawnSync(engine, ['request'], {
        input: JSON.stringify(prepared.request) + '\n', encoding: 'utf8', timeout: 10_000,
      });
      expect(result.status).toBe(0);
      expect(JSON.parse(result.stdout)).toEqual(response);
    }
    const answer = view.result(prepared.result(response)).answer!;
    expect(Object.values(answer.numbers)).toHaveLength(kind === 'Cojun' ? 3 : 2);
    for (const [i, v] of [[0, 1], [1, 1], [3, 0], [5, 3]]) {
      const wrong = value.slice();
      wrong[i] = v;
      expect(() => prepared.result({ status: 'unique', facts: { value: wrong } })).toThrow();
    }
    session.store.setState({ puzzle: { ...state.puzzle, answer } });
    const saved = JSON.parse(writeBoardFile(session, 'play', runtime));
    const { session: opened } = readBoardFile(saved, runtime, true);
    const submitted = programRequest(opened.program, opened.store.getState(), 'judge');
    expect(submitted.state.value).toEqual(value);
    expect(submitted.puzzle).toEqual(row.boardSample);
  });
}

it('recomputes the room size when an excluded cell is removed or restored', () => {
  const { store } = createProgramSession(program, 'Cojun', true);
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const cellId = b.cell(1, 2)!.id;
  const inactive = b.cell(0, 1)!.id;
  const limit = (id: string) => inputDomain(store.getState(), 'answer', id)?.max;
  const check = () => programRequest(program, store.getState(), 'check');
  const symbol = Object.values(state.puzzle.problem.symbols).find(s => s.cellId === inactive)!;
  expect(limit(cellId)).toBe(2);
  expect(limit(inactive)).toBe(0);
  expect(limit(b.cell(0, 0)!.id)).toBe(0);
  expect(state.addNumber({ ...digit, value: '1', cellId: inactive })).toBe('');
  expect(state.addNumber({ ...digit, value: '3', cellId })).toBe('');
  state.removeSymbol(symbol.id);
  expect(limit(cellId)).toBe(5);
  expect(check().state.value).toEqual([2, null, null, null, 0, null]);
  state.undo();
  expect(limit(cellId)).toBe(2);
  expect(check().puzzle).toEqual(record.boardSample);
  state.redo();
  expect(limit(inactive)).toBe(5);
});

it('uses the current cell of a moved exclusion and rejects stale, ambiguous or overlapping marks', () => {
  const { store } = createProgramSession(program, 'Cojun');
  const project = (file: string) => {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const { grid, topology, useTopology } = store.getState();
    const problem = createEmptyElements(), answer = createEmptyElements();
    const read = () => programRequest(program, { grid, topology, useTopology, currentSchemaId: null,
      puzzle: { problem, answer } }, 'check');
    const mark = { id: 'A', cellId: 'a|b', layer: 'problem', pointType: 'cell',
      symbolType: 'line-d2', rotation: 0, size: 'large', color: '#000000' } as const;
    problem.symbols.A = mark;
    const initial = read().state.value;
    answer.numbers.a = { ...digit, cellId: mark.cellId, id: 'a', value: '1' };
    expect(read).toThrow();
    delete answer.numbers.a;
    problem.symbols.b = { ...mark, id: 'b' };
    expect(read).toThrow();
    delete problem.symbols.b;
    for (const extra of [{ cellId: 'cell-92-99' }, { pointType: 'vertex' as const }, { rotation: 90 }]) {
      problem.symbols.A = { ...mark, ...extra };
      expect(read).toThrow();
    }
    return initial;
  };
  const file = JSON.stringify(opaque);
  expect(project(file)).toEqual([0, null, null, null]);
  expect(project(file.replaceAll('"a|b"', '"retired"').replaceAll('"A"', '"a|b"'))).toEqual([null, null, 0, null]);
});
