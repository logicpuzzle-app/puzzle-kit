import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { lattice } from '../constraints/helpers/lattice';
import { listIssue, readListInput } from '../constraints/helpers/boardLists';
import { boardPlan } from '../rule-kit/boardPlan';
import { readListedRuns, writeListedRuns } from '../rule-kit/listedRuns';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { nativeShape, prepareRuleBoard } from '../rule-kit/nativeProgram';
import { solverBoard } from '../rule-kit/solverBoard';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const constraints: Constraint[] = [
  { type: 'tool', tool: 'tapa:panel' },
  { type: 'rule', rule: { type: 'placement', operator: 'subset-of-wall' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
];
const picture = { title: '消す前の盤', h: 4, w: 4, clues: [], grey: [], black: [[0, 0], [1, 1]], marks: [] };
const table = { title: 'ヒント', h: 1, w: 3, clues: [[0, 0, [1]], [0, 1, [1]], [0, 2, [1]]],
  grey: [], black: [], marks: [] };
const item = (panel: object) => ({ k: 'panel', c: [], v: 0, t: JSON.stringify(panel) });
const sheet = { topo: 'square', size: 4, h: 4, w: 4, m: 'shade', params: [], clues: [], items: [item(picture), item(table)] };
const plan = boardPlan(constraints)!;
const sample = ringSample(sheet, plan);
const program = { ...base, constraints, board: boardPlan(constraints, sample),
  collection: { no: 1, category: 'test', author: 'A' } };
const open = () => createProgramSession(program, 'Unnamed', true).store;
const file = (store: ReturnType<typeof open>) =>
  ringProblem(constraints, programRequest(program, store.getState(), 'check').puzzle);

it('derives the mask and the list from one diagram tool and the placement, in any order', () => {
  expect(boardPlan([...constraints].reverse())).toEqual(plan);
  expect(plan.bounds.squareSides).toEqual([4, 6]);
  expect(plan.list).toBe('surrounding');
  expect(plan.background).toBe('allowed');
  expect(nativeShape(constraints)?.tools).toEqual(new Set(['gray', 'surrounding']));
  for (const i of [0, 1, 2]) {
    expect(boardPlan([...constraints, constraints[i]])).toBeUndefined();
    expect(boardPlan(constraints.filter((_, j) => j !== i))).toBeUndefined();
  }
  expect(boardPlan([...constraints, { type: 'tool', tool: 'ring-runs' }])).toBeUndefined();
  expect(boardPlan([...constraints, { type: 'rule', rule: { type: 'ringRuns' } }])).toBeUndefined();
  expect(boardPlan(constraints, { ...sample, cells: sample.cells.with(1, 'seq:1') })?.sample).toBeUndefined();
});

it('keeps occurrences in list slots, independently of the board and the order used in the file', () => {
  expect(sample.list).toEqual(['1', '1', '1']);
  const entries = ['13', '13', '0', '2', '1', '1', '8'];
  expect(readListInput('surrounding', '３１、１３, ０, ２, １, １, ８', 16)).toEqual(entries);
  const [mask, hints] = writeListedRuns({ ...sample, list: entries });
  const panel = JSON.parse(hints.t);
  expect([panel.h, panel.w]).toEqual([2, 6]);
  expect(panel.clues[6]).toEqual([1, 0, [8]]);
  expect(readListedRuns(4, 4, [mask, item({ ...panel, clues: panel.clues.toReversed() })]).list).toEqual(entries);
  for (const invalid of ['', '11,', '00', '01', '11111', '44', '19', '9', '?', '3·1']) {
    expect(readListInput('surrounding', invalid, 16)).toBeUndefined();
  }
  expect(listIssue('surrounding', Array(16).fill('0'), 16)).toEqual({ message: 'grid.listCount', actual: 16, max: 15 });
  expect(listIssue('surrounding', Array(15).fill('0'), 16)).toBeUndefined();
  expect(() => writeListedRuns({ ...sample, list: ['31'] })).toThrow();
});

it('rejects incomplete panels, collisions, malformed hint digits and stray givens', () => {
  const [mask, counts] = sheet.items;
  for (const patch of [{ title: '' }, { h: 6 }, { w: 6 }, { extra: true }, { marks: [[0, 0, 'x']] }, { grey: [[2, 2]] },
    { clues: [[0, 0, [1]]] }, { black: [[1, 2], [1, 2]] }, { black: [[0, 4]] }, { black: [[-1, 1]] }, { black: [[0.5, 1]] }]) {
    expect(() => readListedRuns(4, 4, [item({ ...picture, ...patch }), counts])).toThrow();
  }
  for (const patch of [{ w: 4 }, { h: 3 }, { grey: [[0, 1]] }, { black: [[0, 0]] }, { clues: [] },
    { clues: table.clues.with(2, [0, 1, [2]]) }, { clues: table.clues.with(1, [0, 3, [2]]) },
    ...[[], ['1'], [0, 1], [1, 7], [2.5], [11], ['?']].map(v => ({ clues: table.clues.with(1, [0, 1, v]) }))]) {
    expect(() => readListedRuns(4, 4, [mask, item({ ...table, ...patch })])).toThrow();
  }
  for (const items of [[mask], [counts, mask], [mask, counts, counts], [mask, { ...counts, c: [3] }]])
    expect(() => ringSample({ ...sheet, items }, plan)).toThrow();
  expect(() => ringSample({ ...sheet, clues: [[1, [2]]] }, plan)).toThrow();
});

it('locks the complement for painting, restoration, the checker and returned solutions', () => {
  const store = open(), state = store.getState();
  const b = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!;
  const cellId = b.cell(0, 1)!.id;
  const ink = { layer: 'answer', color: '#000000', cellId } as const;
  const { state: marks } = programRequest(program, state, 'check');
  expect(marks.shade).toEqual(Array.from({ length: 16 }, (_, i) => i === 0 || i === 5 ? null : 0));
  expect(state.addSurface(ink)).toBe('');
  expect(state.setRingClue(cellId, '1')).toBe(false);
  const bad = { ...state, puzzle: { ...state.puzzle, answer: { ...state.puzzle.answer, surfaces: { f: { ...ink, id: 'f' } } } } };
  expect(() => programRequest(program, bad, 'check')).toThrow();
  const { grid, problem } = solverBoard(state);
  const { result } = prepareRuleBoard(constraints, grid, problem);
  const run = (i: number) => result({ status: 'unique', facts: { shade: Array(16).fill(0).with(i, 1) } });
  expect(() => run(1)).toThrow();
  expect(run(0).answer).toBeDefined();
});

it('follows the current board when mask references move, undoing a deletion together with its answer', () => {
  const store = open(), state = store.getState();
  const b = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!;
  const a = b.cell(0, 1)!.id, z = b.cell(2, 2)!.id;
  const raw = state.exportPuzzle();
  for (const [from, other, row, col] of [[a, z, 0, 1], [z, a, 2, 2]] as const) {
    const renamed = raw.replaceAll(JSON.stringify(from), '"9901"').replaceAll(JSON.stringify(other), '"key|c"');
    expect(store.getState().importPuzzle(renamed)).toBe(true);
    const current = store.getState();
    const fill = { layer: 'problem', color: '#d4d4d4' } as const;
    expect(current.addSurface({ ...fill, cellId: from })).toBe('');
    const id = current.addSurface({ ...fill, cellId: '9901' });
    expect(id).toBeTruthy();
    expect(JSON.parse(file(store).items[0].t!).black).toContainEqual([row, col]);
    expect(current.addSurface({ layer: 'answer', color: '#000000', cellId: '9901' })).toBeTruthy();
    current.removeSurface(id);
    expect(file(store)).toEqual(sheet);
    expect(Object.keys(store.getState().puzzle.answer.surfaces)).toHaveLength(0);
    current.undo();
    expect(JSON.parse(file(store).items[0].t!).black).toContainEqual([row, col]);
    expect(Object.keys(store.getState().puzzle.answer.surfaces)).toHaveLength(1);
    current.redo();
    expect(file(store)).toEqual(sheet);
  }
});
