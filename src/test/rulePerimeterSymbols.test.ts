import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { lineExpressions, readExpression } from '../constraints/helpers/lineExpressions';
import { outsideClues } from '../constraints/helpers/runClues';
import { createEmptyElements } from '../store/slices/elements/state';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { nativeShape } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import { perimeterSet } from './perimeterInputs';

const [unrelated] = readRuleRuntime(checker, puzzleKitHost).programs;
const item = (side: number, index: number, t: string) => ({ k: 'out', c: [side, index], t, v: 0 });
const sheet = (items: unknown[]) => ({ topo: 'square', m: 'shade', h: 5, w: 6, size: 5, params: [], clues: [], items });

function example(operator: string, items: unknown[]) {
  const constraints = perimeterSet(operator).reverse();
  const sample = ringSample(sheet(items), boardPlan(constraints)!);
  const program = { ...unrelated, constraints, board: boardPlan(constraints, sample) };
  const { store } = createProgramSession(program, 'New collection', true);
  store.getState().setActiveLayer('problem');
  return { store, state: store.getState(), send: () =>
    ringProblem(constraints, programRequest(constraints, store.getState(), 'check').puzzle).items };
}

it('matches every possible arithmetic result against independent fully drawn lines', () => {
  for (let width = 1; width <= 11; width++) {
    const expected = new Set<string>();
    for (let mask = 0; mask < 2 ** width; mask++) {
      const runs = mask.toString(2).split(/0+/).filter(Boolean).map(r => r.length).sort((a, b) => b - a);
      if (runs.length < 2) continue;
      const [first, ...others] = runs;
      const diff = others.reduce((a, b) => a - b, first);
      expected.add('+' + runs.reduce((a, b) => a + b));
      expected.add('×' + runs.reduce((a, b) => a * b));
      expected.add('−' + (diff < 0 ? '(' + diff + ')' : diff));
      let num = first, den = others.reduce((a, b) => a * b);
      for (let k = first; k > 1; k--) if (!(num % k) && !(den % k)) { num /= k; den /= k; }
      expected.add('÷' + num + (den > 1 ? '/' + den : ''));
    }
    expect(new Set(lineExpressions(width))).toEqual(expected);
  }
  for (const typed of ['/３/２', '/1.5', '÷1,50', '÷6/4']) expect(readExpression(typed, 6)).toBe('÷3/2');
  expect(readExpression('÷2/2', 3)).toBe('÷1');
  expect(readExpression('−(−1)', 6)).toBe('−(-1)');
  expect(readExpression('x12', 8)).toBe('×12');
  expect(readExpression('×1327104', 50)).toBe('×1327104');
  expect(readExpression('×12', 7)).toBeNull();
  expect(lineExpressions(50)).toEqual([]);
  for (const text of ['+0', '÷1/0', '÷0.0000000000000000001', '÷0', '−7', '*3/4', '2', '1+3', '▲', '×0004'])
    expect(readExpression(text, 6)).toBeNull();
});

it('round-trips a fractional result and a negative difference on opposite sides, with resize and history', () => {
  const items = [item(1, 2, '−(-1)'), item(3, 2, '÷3/2')];
  const { state, store, send } = example('run-arithmetic', items);
  expect(state.grid.outerPadding).toBeGreaterThan(state.grid.cellSize);
  expect(send()).toEqual(items);
  expect(state.setOutsideClue('row', 2, '*4', 'right')).toBe(true);
  expect(send()).toEqual([item(1, 2, '×4'), items[1]]);
  expect(state.setOutsideClue('row', 2, '−(-4)', 'left')).toBe(false);
  expect(state.setOutsideClue('row', 2, '0', 'left')).toBe(false);
  state.undo();
  state.resizeGrid({ cols: 5 });
  expect(send()).toEqual([items[0]]);
  expect(store.getState().grid.outerPadding).toBe(state.grid.outerPadding);
  state.undo();
  expect(send()).toEqual(items);
  state.setActiveLayer('answer');
  expect(store.getState().setOutsideClue('row', 2, '', 'right')).toBe(false);
});

it('requires a second line for every comparison and only drops the pair lost by a resize', () => {
  const items = [item(1, 3, '<'), item(2, 4, '='), item(2, 1, '>')];
  const { state, send } = example('line-comparison', items);
  const sorted = [items[0], items[2], items[1]];
  expect(send()).toEqual(sorted);
  expect(state.setOutsideClue('row', 4, '<', 'right')).toBe(false);
  expect(state.setOutsideClue('col', 1, '=', 'top')).toBe(false);
  expect(state.setOutsideClue('col', 5, '=', 'bottom')).toBe(false);
  state.resizeGrid({ cols: 5 });
  expect(send()).toEqual(sorted.slice(0, 2));
  state.undo();
  expect(send()).toEqual(sorted);
});

it('moves a single pivot as a unit, with the solver midpoint when the pivot is absent', () => {
  const initial = item(2, 5, '▲');
  const { state, send, store } = example('balanced-counts', [initial]);
  const keys = Object.keys(state.puzzle.problem.colClues!);
  expect(state.setOutsideClue('col', 2, '▲', 'bottom')).toBe(true);
  expect(send()).toEqual([item(2, 2, '▲')]);
  expect(Object.keys(store.getState().puzzle.problem.colClues!)).toEqual(keys);
  state.undo();
  expect(send()).toEqual([initial]);
  state.resizeGrid({ cols: 5 });
  expect(send()).toEqual([]);
  state.undo();
  expect(send()).toEqual([initial]);
  expect(state.setOutsideClue('col', 5, '', 'bottom')).toBe(true);
  expect(send()).toEqual([]);
});

it('rejects unknown, duplicate, malformed and mixed inputs before handing them to a solver', () => {
  for (const [op, hint] of [['run-arithmetic', '+2'], ['line-comparison', '<'], ['balanced-counts', '▲']]) {
    const constraints = perimeterSet(op);
    const board = boardPlan(constraints)!;
    expect(nativeShape(constraints)?.tools).toEqual(new Set(['ring-runs', 'outside-symbol']));
    const symbol = item(2, 1, hint);
    for (const bad of [symbol, { ...symbol, v: 1 }, { ...symbol, t: '0' }, { ...symbol, t: '' }, { ...symbol, t: 0 },
      { ...symbol, z: false }, item(4, 0, hint), item(2, 6, hint), { k: 'out', c: [2, 2], v: 0 }])
      expect(() => ringSample(sheet([symbol, bad]), board)).toThrow();
    for (const missing of ['ring-runs', 'tapa:out'])
      expect(boardPlan(constraints.filter(c => c.type !== 'tool' || c.tool !== missing))).toBeUndefined();
    const mixed = createEmptyElements();
    mixed.colClues = { token: { side: 'bottom', col: 0, values: [0], text: hint } };
    expect(outsideClues(mixed, board.outsideSymbol!, 5, 6)).toBeNull();
    expect(outsideClues(mixed, 'visible-runs', 5, 6)).toBeNull();
  }
  const rules = perimeterSet('balanced-counts');
  const board = boardPlan(rules)!;
  const a = item(2, 0, '▲');
  expect(() => ringSample(sheet([a, item(2, 1, '▲')]), board)).toThrow();
  const sample = ringSample(sheet([a]), board);
  sample.outside![12] = '▲';
  expect(boardPlan(rules, sample)?.sample).toBeUndefined();
});

it('depends on the logical pair even when the cell and record keys collide or move', () => {
  const { store } = example('line-comparison', []);
  const problem = createEmptyElements();
  problem.rowClues = { 'cell-0-0': { row: 0, side: 'right', text: '<', values: [] } };
  problem.colClues = { 'a|b': { col: 0, side: 'bottom', text: '>', values: [] } };
  const conditions = perimeterSet('line-comparison');
  const file = JSON.stringify(opaque);
  const renamed = file.replaceAll('"a|b"', '"42"');
  const moved = renamed.replaceAll('"42"', '"swap"').replaceAll('"cell-0-0"', '"42"').replaceAll('"swap"', '"cell-0-0"');
  for (const data of [file, renamed, moved]) {
    expect(store.getState().importPuzzle(data)).toBe(true);
    const state = { ...store.getState(), currentSchemaId: null, puzzle: { problem, answer: createEmptyElements() } };
    const read = () => ringProblem(conditions, programRequest(conditions, state, 'judge').puzzle).items;
    expect(read()).toEqual([item(1, 0, '<'), item(2, 0, '>')]);
    problem.numbers.clue = { id: 'clue', layer: 'problem', cellId: 'cell-999-999', value: '1', color: '#000000',
      size: 'medium', position: 'center' };
    expect(read).toThrow();
    delete problem.numbers.clue;
  }
});
