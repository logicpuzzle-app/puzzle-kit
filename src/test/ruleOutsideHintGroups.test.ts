import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { lattice } from '../constraints/helpers/lattice';
import { readOutsideSymbol } from '../constraints/helpers/outsideSymbol';
import { outsideClues } from '../constraints/helpers/runClues';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { nativeShape } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [unrelated] = readRuleRuntime(checker, puzzleKitHost).programs;
const shade: Constraint[] = [
  { type: 'output', layer: 'shade' }, { type: 'action', action: 'shade' },
  { type: 'tool', tool: 'tapa:out' },
];
const hidden: Constraint[] = [
  ...shade,
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square', style: 'easyas' } },
  { type: 'rule', rule: { type: 'placement', operator: 'first-hint' } },
];
const combined: Constraint[] = [
  { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square', style: 'taca' } },
  { type: 'rule', rule: { type: 'placement', operator: 'outside-hints' } },
  { type: 'rule', rule: { type: 'readClue', operator: 'wall-and-runs' } },
  ...shade,
];
const group = (edge: number, i: number, t: string) => ({ k: 'out', c: [edge, i], v: 0, t });
const single = (edge: number, i: number, v: number) => ({ k: 'out', c: [edge, i], v });
const base = { topo: 'square', size: 4, h: 4, w: 5, params: [], m: 'shade', clues: [], cs: 'easyas', items: [] };
const mixed = { ...base, cs: 'taca', pc: 1, clues: [[6, [1, 3]]] };

function example(constraints: Constraint[], input: unknown) {
  const sample = ringSample(input, boardPlan(constraints)!);
  const program = { ...unrelated, constraints, board: boardPlan(constraints, sample) };
  const { store } = createProgramSession(program, 'Another name', true);
  store.getState().setActiveLayer('problem');
  const send = () => ringProblem(constraints, programRequest(constraints, store.getState(), 'check').puzzle);
  return { state: store.getState(), store, send };
}

it('uses the complete placement, tool and inside reading regardless of order or name', () => {
  expect(nativeShape([...hidden].reverse())?.tools).toEqual(new Set(['outside-symbol']));
  expect(nativeShape([...combined].reverse())?.tools).toEqual(new Set(['ring-runs', 'outside-symbol']));
  for (const constraints of [hidden, combined]) {
    for (const c of constraints) {
      if (c.type === 'output' || c.type === 'action') continue;
      expect(boardPlan(constraints.filter(x => x !== c))).toBeUndefined();
    }
    for (const c of [...hidden.slice(-2), ...combined.slice(0, 4), { type: 'rule', rule: { type: 'whiteClues' } } as const]) {
      expect(boardPlan([...constraints, c])).toBeUndefined();
    }
    const swapped = constraints.map(c => c.type === 'rule' && c.rule.type === 'tapaBoard' ?
      { ...c, rule: { ...c.rule, style: constraints === hidden ? 'taca' : 'easyas' } } : c);
    expect(boardPlan(swapped)).toBeUndefined();
  }
});

it('counts separators in a line but uses eight neighbors at the other end of the same row', () => {
  const read = (t: string, side: 'left' | 'right') => readOutsideSymbol('outside-hints', t, 4, side);
  expect(read('１、２', 'left')).toBe('1,2');
  expect(read('2 1', 'left')).toBe('2,1');
  expect(read('2,2', 'left')).toBeNull();
  expect(read('2,2', 'right')).toBe('2,2');
  expect(read('6', 'right')).toBe('6');
  expect(read('1,1,1,1', 'right')).toBe('1,1,1,1');
  expect(readOutsideSymbol('outside-hints', '12', 12, 'top')).toBe('12');
  expect(readOutsideSymbol('outside-hints', '12', 12, 'bottom')).toBeNull();
  expect(readOutsideSymbol('first-hint', '2,2', 4, 'left')).toBe('2,2');
  expect(readOutsideSymbol('outside-hints', '2,2', 4)).toBeNull();
  for (const t of ['1,,2', '0,1', '0,0', ',1', '2,', '01', '1,6', '?', '1.2', '+1', '11', '9']) {
    expect(read(t, 'left')).toBeNull();
    expect(read(t, 'right')).toBeNull();
  }
});

it('keeps zero distinct from deletion and never synthesizes a numeric cell for a hidden hint', () => {
  const items = [single(0, 1, 0), single(1, 3, 6), group(3, 3, '1,2')];
  const { state, send, store } = example(hidden, { ...base, items });
  const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!;
  expect(state.setRingClue(board.rows[0][0], '3')).toBe(false);
  expect(send()).toEqual({ ...base, items });
  expect(state.setOutsideClue('col', 1, '', 'top')).toBe(true);
  expect(send().items).toEqual(items.slice(1));
  state.undo();
  expect(state.setOutsideClue('col', 1, '３、１', 'top')).toBe(true);
  expect(send().items).toEqual([group(0, 1, '3,1'), ...items.slice(1)]);
  state.undo();
  expect(send().items).toEqual(items);
  const layer = store.getState().puzzle.problem;
  const rowClues = Object.fromEntries(Object.values(layer.rowClues!).reverse().map((v, i) => ['opaque-' + i, v]));
  const parsed = outsideClues({ ...layer, rowClues }, 'first-hint', base.h, base.w)!;
  expect(parsed.sides.right.get(3)).toEqual(['6']);
  expect(parsed.sides.left.get(3)).toEqual(['1,2']);
});

it('shrinks the ordered side while retaining an opposite group and the inside clue', () => {
  const items = [group(0, 0, '2,1'), group(1, 2, '2,2'), group(2, 0, '1,4'), group(3, 2, '3,1')];
  const { state, send } = example(combined, { ...mixed, items });
  expect(send()).toEqual({ ...base, cs: 'taca', clues: mixed.clues, items });
  state.resizeGrid({ cols: 4, rows: 3 });
  expect(send()).toMatchObject({ h: 3, w: 4, clues: [[5, [1, 3]]], items: items.slice(1, 3) });
  state.undo();
  expect(send().items).toEqual(items);
  state.redo();
  expect(send().items).toEqual(items.slice(1, 3));
});

it('rejects conflicting labels, wrong side budgets and noncanonical file fields', () => {
  const board = boardPlan(hidden)!;
  for (const invalid of [{ ...base, pc: 1 }, { ...base, clues: [[1, [2]]] }, { ...base, cs: 'taca' }])
    expect(() => ringSample(invalid, board)).toThrow();
  const first = single(0, 1, 0);
  for (const other of [first, group(0, 1, '1,2'), group(0, 2, '1'), group(0, 2, '1 2'), group(0, 2, '1,,2'),
    group(0, 2, '1,6'), group(0, 2, '1、2'), { ...group(0, 2, '1,2'), v: 1 }, { ...first, c: [1, 2], t: undefined },
    single(4, 0, 1), single(1, 4, 3), single(3, -1, 1), single(2, 0, 1.5), single(3, 0, -1)]) {
    expect(() => ringSample({ ...base, items: [first, other] }, board)).toThrow();
  }
  expect(() => ringSample({ ...mixed, items: [group(0, 2, '3,1')] }, boardPlan(combined)!)).toThrow();
});
