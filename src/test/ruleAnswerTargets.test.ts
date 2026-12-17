import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;

const constraints: Constraint[] = [
  { type: 'tool', tool: 'ring-runs' }, { type: 'output', layer: 'shade' }, { type: 'action', action: 'shade' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: { type: 'ringRuns' } }, { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } }, { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
];
const program = { ...base, constraints, board: boardPlan(constraints), collection: { no: 1, category: 'test', author: 'A' } };
function open() {
  const { store } = createProgramSession(program, 'Unnamed');
  const state = store.getState();
  const view = lattice({ ...state, referenceMode: 'topology' })!;
  const check = () => programRequest(program, store.getState(), 'check');
  const mark = { layer: 'answer' as const, color: '#000000' };
  const symbol = { ...mark, symbolType: 'circle', size: 'medium' as const, rotation: 0 };
  const fill = (cellId: string) => state.addSurface({ ...mark, cellId });
  return { state, view, store, mark, symbol, check, fill };
}

for (const mode of ['fill', 'dot', 'typed', 'untyped']) {
  it('rejects stale ' + mode + ' references without changing answers or losing redo', () => {
    const { state, view, store, mark, symbol, fill, check } = open();
    const old = view.cell(0, 1)!.id;
    const data = state.exportPuzzle().replaceAll(JSON.stringify(old), '"current-cell"');
    expect(state.importPuzzle(data)).toBe(true);
    state.setActiveLayer('answer');
    expect(fill('current-cell')).toBeTruthy();
    state.undo();
    expect(state.canRedo()).toBe(true);
    const before = store.getState().puzzle.answer;
    const original = check();
    for (const cellId of [old, 'removed-cell-opaque']) {
      const token = mode === 'fill' || mode === 'dot'
        ? state.addSurface({ ...mark, cellId, displayMode: mode })
        : state.addSymbol({ ...symbol, cellId, ...(mode === 'typed' && { pointType: 'cell' as const }) });
      expect(token).toBe('');
      expect(store.getState().puzzle.answer).toBe(before);
      expect(state.canRedo()).toBe(true);
      expect(check()).toEqual(original);
    }
    state.redo();
    expect(Object.values(store.getState().puzzle.answer.surfaces).map(s => s.cellId)).toEqual(['current-cell']);
    expect(check()).not.toEqual(original);
  });
}

it('resolves a same-named cell and vertex only with the point kind', () => {
  const { state, view, store, symbol, fill } = open();
  const cellId = state.topology!.vertices.values().next().value!.id;
  const old = view.cell(1, 2)!.id;
  expect(state.importPuzzle(state.exportPuzzle().replaceAll(JSON.stringify(old), JSON.stringify(cellId)))).toBe(true);
  expect(state.addSymbol({ ...symbol, cellId })).toBe('');
  expect(state.addSymbol({ ...symbol, cellId, pointType: 'edge' })).toBe('');
  expect(state.addSymbol({ ...symbol, cellId, pointType: 'vertex' })).toBeTruthy();
  expect(state.addSymbol({ ...symbol, cellId, pointType: 'cell' })).toBeTruthy();
  expect(fill(cellId)).toBeTruthy();
  expect(Object.values(store.getState().puzzle.answer.symbols).map(s => s.pointType)).toEqual(['vertex', 'cell']);
});

it('honors active Grid references when a Topology remains attached', () => {
  const { store, state, symbol, view, fill } = open();
  const old = view.cell(1, 1)!.id;
  expect(state.importPuzzle(state.exportPuzzle().replaceAll(JSON.stringify(old), '"only-topology"'))).toBe(true);
  store.setState({ useTopology: false });
  const cellId = lattice({ ...store.getState(), referenceMode: 'grid' })!.cell(1, 1)!.id;
  expect(fill('only-topology')).toBe('');
  expect(state.addSymbol({ ...symbol, cellId: 'only-topology', pointType: 'cell' })).toBe('');
  expect(fill(cellId)).toBeTruthy();
  expect(state.addSymbol({ ...symbol, cellId })).toBeTruthy();
});

it('checks an existing cell at its current position after two IDs are exchanged', () => {
  const { state, view, fill, check } = open();
  const a = view.cell(0, 0)!.id;
  const b = view.cell(2, 1)!.id;
  const data = state.exportPuzzle();
  expect(fill(b)).toBeTruthy();
  const expected = check();
  const moved = data.replaceAll(JSON.stringify(a), '"temporary"')
    .replaceAll(JSON.stringify(b), JSON.stringify(a)).replaceAll('"temporary"', JSON.stringify(b));
  expect(state.importPuzzle(moved)).toBe(true);
  state.setActiveLayer('answer');
  expect(fill(a)).toBeTruthy();
  expect(check()).toEqual(expected);
});

it('refuses missing targets in the problem layer as well', () => {
  const { store, state, mark, symbol } = open();
  state.setActiveLayer('problem');
  const before = store.getState().puzzle.problem;
  const cellId = 'removed-cell-opaque';
  expect(state.addSurface({ ...mark, layer: 'problem', cellId })).toBe('');
  expect(state.addSymbol({ ...symbol, layer: 'problem', cellId })).toBe('');
  expect(store.getState().puzzle.problem).toBe(before);
});
