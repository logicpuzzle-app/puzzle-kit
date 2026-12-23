import { lattice } from '../constraints/helpers/lattice';
import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { readListInput, validList } from '../constraints/helpers/boardLists';
import { distanceCityCount, enoughStations } from '../constraints/helpers/stationDistances';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;

const constraints: Constraint[] = [
  { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:ctext' }, { type: 'tool', tool: 'tapa:label' },
  { type: 'rule', rule: { type: 'placement', operator: 'station-network' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: { type: 'ringRuns' } }, { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } }, { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];
const station = (slot: number) => ({ k: 'ctext', c: [slot], v: 0, t: '駅' });
const marks = [station(2), station(11), station(24)];
const list = ['北 – 南 = 2', '西 – 北 = 1'];
const label = { k: 'label', c: [], v: 0, t: list.join('\n') };
const datum = {
  topo: 'square', h: 5, w: 5, size: 5, m: 'shade', params: [], clues: [[8, [1]]],
  items: [...marks, label],
};
const plan = boardPlan(constraints)!;
const sample = ringSample(datum, plan);
const program = { ...base, constraints, board: boardPlan(constraints, sample),
  collection: { no: 1, category: 'arbitrary', author: 'A' } };
function open() {
  const { store } = createProgramSession(program, 'No name required', true);
  const request = () => programRequest(program, store.getState(), 'check');
  return { store, state: store.getState(), request, file: () => ringProblem(constraints, request().puzzle) };
}

it('selects stations and distances from both input types and the placement constraint', () => {
  expect(plan).toMatchObject({ ring: 'runs', symbolReading: 'station-network', list: 'stationDistances' });
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  for (const [i, omitted] of constraints.entries()) {
    const reduced = boardPlan(constraints.filter((_, j) => i !== j));
    if (omitted.type === 'rule' && ['connected', 'noSquare'].includes(omitted.rule.type))
      expect(reduced).toEqual(plan);
    else expect(reduced, JSON.stringify(omitted)).toBeUndefined();
  }
  expect(boardPlan([...constraints, constraints[0]])).toBeUndefined();
  expect(boardPlan(constraints.with(1, { type: 'tool', tool: 'tapa:grey' }))).toBeUndefined();
  expect(boardPlan(constraints.with(3, { type: 'rule', rule: { type: 'annotation', operator: 'station-network' } }))).toBeUndefined();
  const desc = { id: program.doc.id, key: 'arbitrary', constraints, modes: 'shade', composite: false,
    shapes: [[5, 5, 5], [6, 6, 6], [7, 7, 7]], paintClues: false };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/arbitrary.json');
  expect(() => exampleFile(program, { ...desc, paintClues: true })).toThrow();
});

it('normalizes distance punctuation without renaming cities or tying a name to a slot', () => {
  const read = (text: string) => readListInput('stationDistances', text, 25);
  expect(read('北 - 南 ＝ ２，西–北=1')).toEqual(list);
  expect(read(' Saint-Malo - New York = 12 \nＡ市–Ｂ市=1\n')).toEqual(['Saint-Malo – New York = 12', 'Ａ市 – Ｂ市 = 1']);
  expect(read('')).toEqual([]);
  expect(distanceCityCount(list)).toBe(3);
  expect(enoughStations(list, 2)).toBe(false);
  expect(enoughStations(list, 4)).toBe(true);
  for (const row of ['A – B = 0', 'A – B = 26', 'A – A = 2', 'A – B = 1.5', 'A – B = 01', 'A - = 1',
    'A – B = a', 'A – B = 1²', 'A – B = ④', 'A – B = 4\nB – A = 4', 'A – B = 1\nA – B = 2', 'A – B – C = 1', 'A – B = 2 = 3'])
    expect(read(row), row).toBeUndefined();
  expect(validList('stationDistances', ['A-B=1'], 25)).toBe(false);
  expect(validList('words', [], 25)).toBe(false);
});

it('round trips complete and partial tables and accepts unnamed stations', () => {
  expect(ringSample({ ...datum, items: [label, ...marks.toReversed()] }, plan)).toEqual(sample);
  expect(open().file()).toEqual(datum);
  for (const items of [marks.slice(1), marks, [...marks.slice(0, 2), station(14), marks[2], label]]) {
    const data = { ...datum, items };
    expect(ringProblem(constraints, ringSample(data, plan))).toEqual(data);
  }
  for (const items of [marks.slice(1, 2), [...marks.slice(1), label], [...marks, station(8)], [...marks, station(25)], [...marks, station(2)],
    [...marks, { ...label, c: [0] }], [...marks, label, label], [...marks, { ...label, t: '北 – 南 = 0' }],
    [...marks, { ...station(4), v: 1 }], [...marks, { ...station(4), t: 'A' }], [...marks, { ...label, v: 1 }]])
    expect(() => ringSample({ ...datum, items }, plan)).toThrow();
  expect(boardPlan(constraints, { ...sample, list: ['A – B = 2', 'C – D = 1'] })?.sample).toBeUndefined();
});

it('keeps station cells and distances independent when addresses change or symbols are replaced', () => {
  const { state, store, file } = open();
  state.setActiveLayer('problem');
  const symbols = Object.values(state.puzzle.problem.symbols);
  const encoded = symbols.reduce((file, mark, i) =>
    file.replaceAll(JSON.stringify(mark.cellId), JSON.stringify('opaque-' + (83 - i * 7))), state.exportPuzzle());
  expect(state.importPuzzle(encoded)).toBe(true);
  expect(file()).toEqual(datum);
  const [first] = Object.values(store.getState().puzzle.problem.symbols);
  expect(first.cellId).toMatch(/^opaque-/);
  expect(state.setRingClue(first.cellId, '1')).toBe(true);
  expect(() => file()).toThrow();
  state.undo();
  expect(file()).toEqual(datum);
  state.removeSymbol(first.id);
  expect(state.setRuleList([])).toBe(true);
  expect(file().items).toHaveLength(2);
  state.undo();
  expect(() => file()).toThrow();
  state.undo();
  expect(file()).toEqual(datum);
});

it('uses the current cell position even when a station ID moves or matches a vertex', () => {
  const { state, file } = open();
  state.setActiveLayer('problem');
  const view = lattice({ ...state, referenceMode: 'topology' })!;
  const origin = view.cell(0, 2)!.id;
  const destination = view.cell(0, 3)!.id;
  const shared = state.topology!.vertices.keys().next().value!;
  const data = state.exportPuzzle()
    .replaceAll(JSON.stringify(origin), JSON.stringify(shared))
    .replaceAll(JSON.stringify(destination), JSON.stringify(origin));
  expect(state.importPuzzle(data)).toBe(true);
  expect(file()).toEqual(datum);
  expect(state.setRingClue('cell-999-999', '1')).toBe(false);
  expect(state.setRingClue(origin, '1')).toBe(true);
  expect(file()).toEqual({ ...datum, clues: [[3, [1]], ...datum.clues] });
});
