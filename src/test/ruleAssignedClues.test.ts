import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';
const [base] = readRuleRuntime(checker, puzzleKitHost).programs;

function assigned(listed: boolean): Constraint[] {
  return [
    { type: 'tool', tool: 'tapa:grey' },
    { type: 'tool', tool: listed ? 'tapa:label' : 'tapa:out' },
    { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
    { type: 'rule', rule: { type: 'placement', operator: listed ? 'place-hint-sets' : 'place-combinations' } },
    { type: 'rule', rule: { type: 'connected', color: 'black' } },
    { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
    { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  ];
}

const mask = { k: 'grey', c: [0, 3, 21, 34], v: 0 };
const header = { k: 'label', c: [], v: 0, t: '0 ／ 1,2 ／ 1,2 ／ 8' };
const rim = [[0, 1], [1, 2], [2, 3], [3, 5]].map((c, i) => ({ k: 'out', c, v: [6, 4, 2, 1][i] }));
const puzzle = (listed: boolean) => ({
  topo: 'square', size: 6, h: 6, w: 6, m: 'shade',
  params: [], items: [mask, ...(listed ? [header] : rim)], clues: [],
});
function open(listed: boolean) {
  const constraints = assigned(listed);
  const plan = boardPlan(constraints)!;
  const sample = ringSample(puzzle(listed), plan);
  const program = { ...base, constraints, board: boardPlan(constraints, sample),
    collection: { no: 1, category: 'test', author: 'A' } };
  const store = createProgramSession(program, 'Unnamed', true).store;
  const request = () => programRequest(program, store.getState(), 'check');
  const file = () => ringProblem(constraints, request().puzzle);
  const state = store.getState();
  const view = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!;
  return { program, constraints, plan, sample, state, file, view, request };
}

for (const listed of [true, false]) {
  it('requires exactly the tools and predicates for ' + (listed ? 'a clue list' : 'distinct clues'), () => {
    const { program, constraints, plan, sample, file } = open(listed);
    expect(boardPlan(constraints.toReversed())).toEqual(plan);
    for (const i of [0, 1, 2, 3, 4, 5, 6, 7])
      expect(boardPlan(constraints.filter((_, j) => i !== j))).toBeUndefined();
    expect(boardPlan(constraints.with(1, assigned(!listed)[1]))).toBeUndefined();
    expect(boardPlan([...constraints, constraints[3]])).toBeUndefined();
    expect(plan.background).toBe('hint-site');
    expect(sample.list).toEqual(listed ? ['0', '12', '12', '8'] : undefined);
    const desc = { id: program.doc.id, key: 'arbitrary', constraints, modes: 'shade', composite: false,
      shapes: listed ? [[10, 10, 10], [8, 8, 8], [6, 6, 6]] : [], paintClues: true };
    expect(exampleFile(program, desc)).toBe('/rule-tapa/data/arbitrary.json');
    expect(file()).toEqual(puzzle(listed));
  });

  it('rejects misplaced clues and ambiguous sites for ' + (listed ? 'a clue list' : 'distinct clues'), () => {
    const plan = boardPlan(assigned(listed))!, src = puzzle(listed);
    expect(() => ringSample({ ...src, clues: [[1, [1]]] }, plan)).toThrow();
    expect(() => ringSample({ ...src, pc: 1 }, plan)).toThrow();
    for (const c of [[0, 1, 1, 3], [3, 7, 8, 36], [0.5, 3, 7, 9], []])
      expect(() => ringSample({ ...src, items: [{ ...mask, c }, ...src.items.slice(1)] }, plan)).toThrow();
    for (const item of [mask, header, ...rim])
      expect(() => ringSample({ ...src, items: [...src.items, item] }, plan)).toThrow();
    const cells = Array(36).fill(null);
    cells[1] = 'seq:2';
    expect(boardPlan(assigned(listed), { ...ringSample(src, plan), cells })?.sample).toBeUndefined();
  });
}

it('keeps duplicate groups and zeros while requiring exactly one group per site', () => {
  const { plan, state, request, file, view, sample, constraints } = open(true);
  for (const t of ['0 ／ 1,2 ／ 8', '9 ／ 1 ／ 2 ／ 3', '0 ／ 3,,2 ／ 0 ／ 1', '4,4 ／ 1 ／ 2 ／ 3', '0,1 ／ 0 ／ 1 ／ 1'])
    expect(() => ringSample({ ...puzzle(true), items: [mask, { ...header, t }] }, plan)).toThrow();
  expect(boardPlan(constraints, { ...sample, list: ['1'] })?.sample).toBeUndefined();
  expect(state.setRuleList(['12', '12', '0'])).toBe(true);
  expect(request).toThrow();
  state.undo();
  expect(file()).toEqual(puzzle(true));
  expect(state.setRingClue(view.cell(0, 2)!.id, '1')).toBe(false);
  const target = Object.values(state.puzzle.problem.surfaces).find(s => s.cellId === view.cell(0, 3)!.id)!;
  state.removeSurface(target.id);
  expect(request).toThrow();
  expect(state.setRuleList(['12', '12', '0'])).toBe(true);
  expect(file().items).toEqual([{ ...mask, c: [0, 21, 34] }, { ...header, t: '1,2 ／ 1,2 ／ 0' }]);
  state.undo();
  state.undo();
  expect(file()).toEqual(puzzle(true));
});

it('allows positive first runs from all four sides and uses the current side length', () => {
  const { state, file, plan } = open(false);
  const rect = { ...puzzle(false), w: 7, items: [mask, { k: 'out', v: 7, c: [1, 5] }] };
  expect(ringSample(rect, plan).w).toBe(7);
  for (const [edge, index, v] of [[0, 5, 7], [1, 6, 1], [2, 7, 6], [2, 3, 0], [3, 4, -1], [4, 0, 1]])
    expect(() => ringSample({ ...rect, items: [mask, { k: 'out', c: [edge, index], v }] }, plan)).toThrow();
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    const edit = (v: string) => state.setOutsideClue(side === 'top' || side === 'bottom' ? 'col' : 'row', 0, v, side);
    expect(edit('0')).toBe(false);
    expect(edit('7')).toBe(false);
    expect(edit('6')).toBe(true);
    expect(file().items).toHaveLength(6);
    state.undo();
    expect(file()).toEqual(puzzle(false));
  }
});

it('resolves moved cell keys without treating names as coordinates or confusing vertices with cells', () => {
  const { state, file, view } = open(false);
  const old = view.cell(0, 3)!.id, next = view.cell(0, 1)!.id;
  const shared = state.topology!.vertices.values().next().value!.id;
  const data = state.exportPuzzle();
  const rename = (s: string, from: string, to: string) => s.replaceAll(JSON.stringify(from), JSON.stringify(to));
  expect(state.importPuzzle(rename(rename(data, old, shared), next, '0003'))).toBe(true);
  expect(file()).toEqual(puzzle(false));
  const fill = (cellId: string) => state.addSurface({ layer: 'answer', color: '#000000', cellId });
  for (const id of [shared, old, 'missing-7']) expect(fill(id), id).toBe('');
  expect(fill('0003')).toBeTruthy();
  expect(state.importPuzzle(rename(rename(data, old, 'different'), next, old))).toBe(true);
  expect(fill('different')).toBe('');
  expect(fill(old)).toBeTruthy();
});
