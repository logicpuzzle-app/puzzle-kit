import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { listIssue, readListInput } from '../constraints/helpers/boardLists';
import { pentominoes, referenceShape } from '../constraints/helpers/pentominoes';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { pieceItem, pieceName } from '../rule-kit/pieceStock';
import { programRequest } from '../rule-kit/programCheck';
import { nativeShape, prepareRuleBoard } from '../rule-kit/nativeProgram';
import { solverBoard } from '../rule-kit/solverBoard';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const constraints = (region: boolean): Constraint[] => [
  { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:panel' },
  { type: 'rule', rule: { type: 'placement', operator: region ? 'region-pentominoes' : 'cover-pentominoes' } },
  { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  ...region ? [{ type: 'tool' as const, tool: 'tapa:region' }] : [],
];
const diagram = (p: unknown) => ({ k: 'panel', c: [], v: 0, t: JSON.stringify(p) });
const region = (c: number[]) => ({ k: 'region', c, v: 0 });
const stock = ['N', 'T', 'Z'].map(pieceItem);
const sheet = { topo: 'square', size: 5, h: 5, w: 5, m: 'shade', params: [], items: stock, clues: [[0, [1]], [2, [2]]] };
const plan = boardPlan(constraints(false))!;
const sample = ringSample(sheet, plan);
const program = { ...base, constraints: constraints(false), board: boardPlan(constraints(false), sample),
  collection: { no: 1, category: 'test', author: 'A' } };
const open = () => createProgramSession(program, 'Example', true).store;
const file = (store: ReturnType<typeof open>) =>
  ringProblem(program.constraints, programRequest(program, store.getState(), 'check').puzzle);

it('combines a numbered ring with stock and optional room boundaries by placement', () => {
  for (const withRooms of [true, false]) {
    const set = constraints(withRooms);
    const p = boardPlan(set)!;
    expect(boardPlan([...set].reverse())).toEqual(p);
    expect(p.bounds.squareSides).toEqual(withRooms ? [5, 6, 8] : [5, 6]);
    expect(p.list).toBe('pentominoes');
    expect(!!p.region).toBe(withRooms);
    expect(nativeShape(set)?.tools).toEqual(new Set(['ring-runs', 'pentominoes', ...withRooms ? ['region'] : []]));
    for (const i of [0, 1, 2, 3, 4]) expect(boardPlan(set.filter((_, j) => j !== i))).toBeUndefined();
    for (const i of [0, 1, 2]) expect(boardPlan([...set, set[i]])).toBeUndefined();
    expect(boardPlan(set.with(2, constraints(!withRooms)[2]))).toBeUndefined();
    expect(boardPlan([...set, { type: 'rule', rule: { type: 'placement', operator: 'fold-board' } }])).toBeUndefined();
  }
});

it('keeps each copy and validates both the diagram title and each of the five cells', () => {
  const names = Object.keys(pentominoes);
  expect(names).toHaveLength(11);
  for (const name of names) {
    const item = pieceItem(name);
    expect(pieceName(item)).toBe(name);
    const p = JSON.parse(item.t);
    expect(p.black).toHaveLength(5);
    expect(pieceName(diagram({ ...p, black: p.black.toReversed() }))).toBe(name);
    for (const patch of [{ black: p.black.with(1, p.black[0]) }, { black: p.black.with(0, [0, p.w]) },
      { black: p.black.with(1, [-1, 1]) }, { h: p.h + 1 }, { clues: [[0, 0, [1]]] },
      { title: name === 'Y' ? 'Z' : 'Y' }, { title: '__proto__' }, { extra: true }])
      expect(() => pieceName(diagram({ ...p, ...patch }))).toThrow();
    expect(() => pieceName({ ...item, c: [4] })).toThrow();
  }
  expect(() => pieceItem('P')).toThrow();
  expect(referenceShape('I').black).toEqual([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]]);
  expect(() => ringSample({ ...sheet, items: [] }, plan)).toThrow();
  expect(() => ringSample({ ...sheet, items: [...stock, region([0])] }, plan)).toThrow();
});

it('checks that a room example has exactly one diagram per room and a complete partition', () => {
  const set = constraints(true), rooms = boardPlan(set)!;
  const top = region([0, 1, 2, 3, 4]), rest = region(Array.from({ length: 20 }, (_, i) => i + 5));
  const tile = pieceItem('I');
  const board = { ...sheet, items: [top, tile, rest, tile], clues: [] };
  const full = ringSample(board, rooms);
  expect(full.list).toEqual(['I', 'I']);
  expect(full.borders).toHaveLength(40);
  const saved = ringProblem(set, full);
  expect(saved.items).toEqual([top, rest, tile, tile]);
  for (const items of [[top, rest, tile], [top, top, tile, tile], [top, tile], [top, { ...rest, v: 1 }, tile, tile],
    [top, { ...rest, t: 'unknown' }, tile, tile]])
    expect(() => ringSample({ ...board, items }, rooms)).toThrow();
});

it('counts five cells per piece, including duplicate shapes, when resizing', () => {
  expect(readListInput('pentominoes', 'f、Ｆ, u', 15)).toEqual(['F', 'F', 'U']);
  for (const text of ['P', 'F,,U', 'V, 3', 'S', 'constructor', 'FI'])
    expect(readListInput('pentominoes', text, 25)).toBeUndefined();
  expect(listIssue('pentominoes', ['F', 'F', 'U'], 14)).toEqual({ message: 'grid.listCount', actual: 3, max: 2 });
  const store = open(), state = store.getState();
  expect(file(store)).toEqual(sheet);
  state.resizeGrid({ rows: 6, cols: 6 });
  expect(state.setRuleList(Array(6).fill('F'))).toBe(true);
  state.resizeGrid({ rows: 5, cols: 5 });
  expect(store.getState().grid.rows).toBe(6);
  expect(file(store).items).toHaveLength(6);
  state.undo();
  state.undo();
  expect(file(store)).toEqual(sheet);
});

it('does not derive board references from the order or names of pieces', () => {
  const store = open(), state = store.getState();
  const list = ['F', 'F', 'N'];
  expect(state.setRuleList(list)).toBe(true);
  list[1] = 'Z';
  expect(file(store)).toEqual({ ...sheet, items: ['F', 'F', 'N'].map(pieceItem) });
  state.undo();
  expect(file(store)).toEqual(sheet);
  state.redo();
  expect(file(store).items).toEqual(['F', 'F', 'N'].map(pieceItem));
  const view = solverBoard(store.getState());
  const problem = structuredClone(view.problem);
  Object.values(problem.numbers)[0].cellId = 'unknown-cell';
  expect(() => prepareRuleBoard(program.constraints, view.grid, problem)).toThrow();
  expect(() => prepareRuleBoard(program.constraints, view.grid, { ...view.problem, ruleParameters: { list: ['P'] } })).toThrow();
});
