import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { boundaryLabels, boundaryRunSymbol, readBoundaryRun, validBoundaryRuns } from '../constraints/helpers/boundaryRuns';
import { boardPlan } from '../rule-kit/boardPlan';
import { sampleBoundaryRuns, boundaryRunItems } from '../rule-kit/boundaryRuns';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;

const constraints: Constraint[] = [
  { type: 'tool', tool: 'tapa:edge' }, { type: 'tool', tool: 'tapa:node' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: { type: 'placement', operator: 'assign-side-hints' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
];
const edge = { k: 'edge', c: [1, 2], v: 2, t: '1,2' };
const node = { k: 'node', c: [1, 2], v: 0, t: '0' };
const datum = {
  topo: 'square', h: 6, w: 6, size: 6, m: 'shade', params: [], clues: [],
  items: [edge, { ...edge, c: [9, 15], t: '1,1,1,1' }, node, { ...node, c: [4, 1], t: '8' }],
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

it('selects boundary clues from both input types and the placement constraint', () => {
  expect(plan.ring).toBe('boundary-runs');
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  for (const [i, omitted] of constraints.entries()) {
    const reduced = boardPlan(constraints.filter((_, j) => i !== j));
    if (omitted.type === 'rule' && ['connected', 'noSquare'].includes(omitted.rule.type))
      expect(reduced).toEqual(plan);
    else expect(reduced, JSON.stringify(omitted)).toBeUndefined();
  }
  expect(boardPlan([...constraints, constraints[0]])).toBeUndefined();
  expect(boardPlan(constraints.with(1, { type: 'tool', tool: 'tapa:grey' }))).toBeUndefined();
  expect(boardPlan(constraints.with(3, { type: 'rule', rule: { type: 'annotation', operator: 'assign-side-hints' } }))).toBeUndefined();
  const desc = { id: program.doc.id, key: 'arbitrary', constraints, modes: 'shade', composite: false,
    shapes: [[6, 6, 6], [8, 8, 8], [10, 10, 10]], paintClues: true };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/arbitrary.json');
  expect(() => exampleFile(program, { ...desc, paintClues: false })).toThrow();
});

it('offers exactly the possible circular run lengths, including zero and a full ring', () => {
  const labels = new Set<string>();
  for (let mask = 0; mask < 256; mask++) {
    const bits = mask.toString(2).padStart(8, '0');
    const start = Math.max(0, bits.indexOf('0'));
    const runs = (bits.slice(start) + bits.slice(0, start)).match(/1+/g);
    labels.add(runs?.map(s => s.length).sort().join(',') ?? '0');
  }
  expect([...boundaryLabels].sort()).toEqual([...labels].sort());
  for (const label of labels) {
    expect(readBoundaryRun(boundaryRunSymbol(label))).toBe(label);
    const item = { ...node, t: label.split(',').reverse().join(',') };
    expect(boundaryRunItems(6, 6, sampleBoundaryRuns(6, 6, [item]))).toEqual([{ ...node, t: label }]);
  }
});

it('validates each scope, format and coordinate before accepting a sample', () => {
  expect(sample.cells.every(value => value === null)).toBe(true);
  expect(sample.boundaryRuns!.edge).toHaveLength(60);
  expect(sample.boundaryRuns!.vertex).toHaveLength(25);
  expect(boundaryRunItems(6, 6, sampleBoundaryRuns(6, 6, datum.items.toReversed()))).toEqual(datum.items);
  expect(boundaryRunItems(6, 6, sampleBoundaryRuns(6, 6, [{ ...edge, c: [2, 1] }]))).toEqual([edge]);
  for (const bad of [
    { ...edge, c: [5, 6] }, { ...edge, c: [2, 9] }, { ...edge, c: [1, 1] }, { ...edge, c: [-1, 5] },
    { ...node, c: [0, 2] }, { ...node, c: [1, 6] }, { ...node, c: [2, 1.5] }, { ...node, c: ['3', 2] },
    { ...node, v: 2 }, { ...edge, v: 0 }, { ...edge, ignored: true }, { ...node, k: 'label' },
    ...['', '1,', '1,6', '3,4', '01', '0,1', '9', '1,1,1,2', '1 2', '1.2', '?'].map(t => ({ ...edge, t })),
  ]) expect(() => ringSample({ ...datum, items: [bad] }, plan)).toThrow();
  for (const duplicate of [node, { ...edge, c: [2, 1] }])
    expect(() => ringSample({ ...datum, items: [...datum.items, duplicate] }, plan)).toThrow();
  expect(() => ringSample({ ...datum, clues: [[1, [2]]] }, plan)).toThrow();
  const runs = sample.boundaryRuns!;
  for (const value of [{ ...runs, edge: [] }, { ...runs, vertex: Array(25) }, { ...runs, vertex: runs.vertex.with(0, '9') },
    { ...runs, something: [] }, null]) {
    expect(validBoundaryRuns(6, 6, value)).toBe(false);
    expect(boardPlan(constraints, { ...sample, boundaryRuns: value })?.sample).toBeUndefined();
  }
  expect(boardPlan(constraints, { ...sample, cells: sample.cells.with(0, 'seq:1') })?.sample).toBeUndefined();
});

it('keeps an edge and a vertex with identical file coordinates independent when replacing and undoing', () => {
  const { state, file, store } = open();
  state.setActiveLayer('problem');
  expect(file()).toEqual(datum);
  const mark = Object.values(state.puzzle.problem.symbols).find(v => v.symbolType === boundaryRunSymbol('1,2'))!;
  const { id, ...element } = mark;
  expect(state.addSymbol({ ...element, pointType: 'cell' })).toBe('');
  expect(state.addSymbol({ ...element, symbolType: boundaryRunSymbol('5,5') })).toBe('');
  const outer = [...state.topology!.edges.values()].find(e => e.adjacentCells.length === 1)!;
  expect(state.addSymbol({ ...element, cellId: outer.id })).toBe('');
  expect(state.addSymbol({ ...element, symbolType: boundaryRunSymbol('0') })).toBe(id);
  expect(file().items).toEqual(datum.items.with(0, { ...edge, t: '0' }));
  expect(Object.keys(store.getState().puzzle.problem.symbols)).toHaveLength(4);
  state.undo();
  expect(file()).toEqual(datum);
  state.redo();
  expect(file().items).toContainEqual(node);
});

it('projects opaque topology references to incident cells and vertex rows after a save', () => {
  const { state, store, file } = open();
  state.setActiveLayer('problem');
  const marks = Object.values(state.puzzle.problem.symbols);
  const encoded = marks.reduce((file, mark, i) =>
    file.replaceAll(JSON.stringify(mark.cellId), JSON.stringify('key-' + (55 - i))), state.exportPuzzle());
  expect(state.importPuzzle(encoded)).toBe(true);
  expect(file()).toEqual(datum);
  for (const mark of marks) expect(state.addSymbol(mark)).toBe('');
  expect(Object.values(store.getState().puzzle.problem.symbols).every(s => s.cellId.startsWith('key-'))).toBe(true);
  expect(file()).toEqual(datum);
});

it('rejects duplicate and one-sided incidence without replacing the existing hint', () => {
  const { state, store } = open();
  state.setActiveLayer('problem');
  const topology = state.topology!;
  for (const mark of Object.values(state.puzzle.problem.symbols)) {
    const target = mark.pointType === 'edge' ? topology.edges.get(mark.cellId)! : topology.vertices.get(mark.cellId)!;
    const other = [...topology.cells.keys()].find(id => !target.adjacentCells.includes(id))!;
    const original = target.adjacentCells;
    for (const id of [original[1], other]) {
      target.adjacentCells = original.with(0, id);
      try {
        expect(state.addSymbol({ ...mark, symbolType: boundaryRunSymbol('3') })).toBe('');
        expect(store.getState().puzzle.problem.symbols[mark.id]).toEqual(mark);
      } finally {
        target.adjacentCells = original;
      }
    }
  }
});
