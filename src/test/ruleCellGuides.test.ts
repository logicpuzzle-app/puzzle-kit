import { it, expect } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { guideColor, guidePaths, projectGuides, type Guide } from '../constraints/helpers/cellGuides';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { nativeShape } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';
import { createPuzzleStore } from '../store/puzzleStore';
import type { SpecialElement } from '../types';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const rules = (kind: Guide): Constraint[] => [
  { type: 'rule', rule: { type: 'placement', operator: kind === 'thermo' ? 'prefix-filled' : 'reflected-paths' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:' + kind },
  { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
];
const item = (k: Guide, c: number[]) => ({ k, c, v: 0 });
const sheet = { topo: 'square', h: 6, w: 6, size: 6, m: 'shade', params: [], clues: [[2, [1]]] };

it.each(['thermo', 'path'] as const)('keeps the order of %s cells independent of the puzzle name and the answer', kind => {
  const constraints = rules(kind);
  const points = kind === 'thermo' ? [8, 7, 1, 2] : [2, 7, 14, 13, 12];
  const input = { ...sheet, items: [item(kind, points), item(kind, [35, 34])] };
  const sample = ringSample(input, boardPlan(constraints)!);
  const program = { ...base, constraints, board: boardPlan(constraints, sample) };
  const { store } = createProgramSession(program, 'Unrelated name', true);
  const read = () => programRequest(constraints, store.getState(), 'check');
  expect(nativeShape(constraints)?.tools).toEqual(new Set(['special-' + kind, 'ring-runs']));
  expect(read().puzzle.guides).toEqual([points, [35, 34]]);
  expect(ringProblem(constraints, read().puzzle)).toEqual(input);
  const state = store.getState();
  const guide = Object.values(state.puzzle.problem.specials)[1];
  state.removeSpecial(guide.id);
  expect(read().puzzle.guides).toEqual([points]);
  state.undo();
  state.setActiveLayer('answer');
  expect(state.addSurface({ layer: 'answer', color: '#000000', cellId: guide.points[0] })).toBeTruthy();
  expect(read().state.shade?.[35]).toBe(1);
  expect(ringProblem(constraints, read().puzzle)).toEqual(input);
  expect(read().puzzle.cells[2]).toBe('seq:1');
  expect(read().state.line).toBeUndefined();
});

it.each(['thermo', 'path'] as const)('rejects partial, mismatched and ambiguous %s descriptions', kind => {
  const constraints = rules(kind), plan = boardPlan(constraints)!;
  expect(plan.bounds.squareSides).toEqual([6, 8, 10]);
  for (const entry of constraints) expect(boardPlan(constraints.filter(c => c !== entry))).toBeUndefined();
  const other = kind === 'thermo' ? 'path' : 'thermo';
  expect(boardPlan([rules(other)[0], ...constraints.slice(1)])).toBeUndefined();
  expect(boardPlan([...constraints, { type: 'tool', tool: 'tapa:circle' }])).toBeUndefined();
  expect(boardPlan([...constraints, constraints[0]])).toBeUndefined();
  const valid = item(kind, [7, 8]);
  for (const extra of [{ v: 1 }, { k: other }, { c: [6] }, { c: ['7', 8] }, { t: 'x' }])
    expect(() => ringSample({ ...sheet, items: [{ ...valid, ...extra }] }, plan)).toThrow();
  for (const extra of [{ w: 8 }, { h: 5, w: 5, size: 5 }, { pc: 1 }])
    expect(() => ringSample({ ...sheet, items: [valid], ...extra }, plan)).toThrow();
  for (const guides of [undefined, [null], [[]], [[3]], [[0, 1, 0]], [[5, 6]], [[-1, 0]],
    [[36, 35]], [[2.5, 3]], [[6, 7], [7, 8]], [[0, 7], [6, 1]], [[0, 7, 6, 1]]]) {
    expect(() => guidePaths(kind, 6, 6, guides)).toThrow();
    expect(boardPlan(constraints, { h: 6, w: 6, cells: Array(36).fill(null), guides })?.sample).toBeUndefined();
  }
  expect(guidePaths(kind, 6, 6, [])).toEqual([]);
});

it('scopes each path to cells and refuses stale, mixed or ambiguous guides', () => {
  const store = createPuzzleStore().useStore;
  const read = (source: string, points: string[], changes?: Partial<SpecialElement>) => {
    expect(store.getState().importPuzzle(source)).toBe(true);
    const state = store.getState();
    const { rows } = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!;
    const part: SpecialElement = { id: 'g', type: 'thermo', color: guideColor, layer: 'problem', points };
    return projectGuides('thermo', rows, { g: { ...part, ...changes } });
  };
  const file = JSON.stringify(opaque);
  const renamed = file.replaceAll('"a|b"', '"42"');
  const moved = renamed.replaceAll('"42"', '"swap"').replaceAll('"cell-0-0"', '"42"').replaceAll('"swap"', '"cell-0-0"');
  expect(read(file, ['a|b', 'A'])).toEqual([[0, 2]]);
  expect(read(renamed, ['42', 'A'])).toEqual([[0, 2]]);
  expect(read(moved, ['42', 'cell-0-0'])).toEqual([[1, 0]]);
  expect(() => read(moved, ['42', 'A'])).toThrow();
  expect(() => read(renamed, ['a|b', 'A'])).toThrow();
  expect(() => read(renamed, ['cell-1-0', '42'])).toThrow();
  for (const change of [{ id: 'other' }, { type: 'path' as const }, { layer: 'answer' as const }, { data: {} }, { color: 'transparent' }])
    expect(() => read(file, ['a|b', 'A'], change)).toThrow();
});
