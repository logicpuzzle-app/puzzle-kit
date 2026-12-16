import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { lattice } from '../constraints/helpers/lattice';
import { readRingInput } from '../constraints/helpers/runValues';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { nativeShape } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringValues } from '../rule-kit/ringPlan';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [other] = readRuleRuntime(checker, puzzleKitHost).programs;
const constraints: Constraint[] = [
  { type: 'rule', rule: { type: 'placement', operator: 'directional-runs' } },
  { type: 'tool', tool: 'tapa:ctext' }, { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square', style: 'radar' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];
const plan = boardPlan(constraints)!;
const item = (slot: number, t: string) => ({ k: 'ctext', c: [slot], v: 0, t });
const sheet = { topo: 'square', size: 6, h: 6, w: 6, m: 'shade', cs: 'radar', params: [],
  clues: [[0, [0]], [8, [1, 2]]], items: [item(7, '2← 1'), item(17, '1↑ 1↓')] };
const example = { ...other, constraints, board: boardPlan(constraints, ringSample(sheet, plan)) };

it('combines numeric and written clues by the placement, tools and board format', () => {
  expect(boardPlan([...constraints].reverse())).toMatchObject({
    ring: 'directional-runs', bounds: { squareSides: [6, 8, 10] }, numberClues: 'white',
  });
  expect(nativeShape(constraints)?.tools).toEqual(new Set(['ring-runs']));
  for (const index of [0, 1, 2, 3, 4, 5]) expect(boardPlan(constraints.filter((_, i) => i !== index))).toBeUndefined();
  for (const edit of [
    { type: 'rule', rule: { type: 'readClue', operator: 'directional-runs' } },
    { type: 'rule', rule: { type: 'placement', operator: 'visible-wall' } },
    { type: 'rule', rule: { type: 'placement', operator: 'directional-runs', extra: true } },
  ] as Constraint[]) expect(boardPlan([edit, ...constraints.slice(1)])).toBeUndefined();
  for (const c of constraints.slice(0, 6)) expect(boardPlan([...constraints, c])).toBeUndefined();
  expect(boardPlan(constraints.map(c => c.type === 'tool' && c.tool === 'tapa:ctext' ?
    { ...c, tool: 'tapa:label' } : c))).toBeUndefined();
});

it('can put a side on some, all or none of the lengths without claiming the whole ray', () => {
  const mode = 'directional-runs';
  for (const [raw, canonical] of [
    ['０', '0'], ['8→', '8→'], ['1↑1↑', '1↑ 1↑'], ['１２', '1 2'], ['１、３←', '1 3←'],
    ['3→,1 1↑', '3→ 1 1↑'], ['1← 1 1↑ 1→', '1← 1 1↑ 1→'],
  ]) {
    expect(readRingInput(raw, mode)).toEqual([canonical]);
    expect(ringValues('text:' + canonical, mode)).toEqual([canonical]);
    if (raw !== canonical) expect(ringValues('text:' + raw, mode)).toBeUndefined();
    expect(ringValues('seq:' + canonical, mode)).toBeUndefined();
  }
  for (const text of ['←1', '1 0', '0→', '9↑', '1↖', '↓1 →2', '2↓ 5', '1↑ 1 1 2', '1←→', '1,,1', '1↑ ?', '2↑ ' + '1'.repeat(30)])
    expect(readRingInput(text, mode)).toBeNull();
});

it('moves a clue between the number array and the marked slots, undoing exactly', () => {
  const store = createProgramSession(example, 'Other name', true).store;
  const read = () => ringProblem(constraints, programRequest(constraints, store.getState(), 'judge').puzzle);
  expect(read()).toEqual(sheet);
  const state = store.getState();
  const grid = lattice({ ...state, referenceMode: 'topology' })!;
  const a = grid.cell(1, 1)!, b = grid.cell(1, 2)!;
  expect(state.setRingClue(a.id, '２、１')).toBe(true);
  expect(read()).toMatchObject({ clues: [[0, [0]], [7, [2, 1]], [8, [1, 2]]], items: [sheet.items[1]] });
  expect(state.setRingClue(b.id, '１↑、２')).toBe(true);
  expect(read()).toMatchObject({ clues: [[0, [0]], [7, [2, 1]]], items: [item(8, '1↑ 2'), sheet.items[1]] });
  expect(state.setRingClue(b.id, '←1 →2')).toBe(false);
  state.undo();
  state.undo();
  expect(read()).toEqual(sheet);
});

it('refuses duplicate, conflicting and malformed example cells', () => {
  for (const change of [
    { cs: undefined }, { pc: 1 }, { items: [item(0, '2↓')] }, { items: [item(7, '2↓'), item(7, '1↑')] },
    { items: [item(36, '1↓')] }, { items: [item(3, '1↑3')] }, { items: [item(2, '1 2')] },
    { items: [item(2, '0')] }, { items: [item(2, '1→ 6')] }, { clues: [[0, [0, 1]]] },
    { clues: [[8, [-1]]] }, { clues: [[7, [2]]] },
    ...[{ v: 1 }, { k: 'label' }, { c: [1, 2] }, { extra: 1 }].map(edit => ({ items: [{ ...item(2, '2↑'), ...edit }] })),
  ]) expect(() => ringSample({ ...sheet, ...change }, plan)).toThrow();
});
