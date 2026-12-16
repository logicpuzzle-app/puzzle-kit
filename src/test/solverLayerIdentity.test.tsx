import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { TrialStackLayer } from '../components/canvas/TrialStackLayer';
import { gridEdgeAt, gridVertexAt, gridEndpoints, gridCellAt } from '../utils/gridReferences';
import { resolveLinePoints } from '../utils/lineReferences';
import { SolverLayer } from '../components/canvas/SolverLayer';
import { createEmptyElements } from '../store/slices/elements/state';
import type { PuzzleElements, LineElement } from '../types';

afterEach(cleanup);
const segment = Object.values(fixture.state.answer.lines)[0] as LineElement;
function display(changes: Partial<PuzzleElements>, missingGraph = false) {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  expect(store.getState().useTopology).toBe(true);
  if (missingGraph) store.setState({ topology: null });
  store.getState().enterSolverMode({ success: true, status: 'solved', answer: { ...createEmptyElements(), ...changes } });
  return render(<PuzzleStoreProvider store={store}><svg><SolverLayer /></svg></PuzzleStoreProvider>).container;
}
const positions = (view: HTMLElement) => [...view.querySelectorAll('line')].map(node =>
  ['x1', 'y1', 'x2', 'y2'].map(key => Number(node.getAttribute(key))));

it('draws a solver line between the selected vertices even when the first cell and edge have the same ID', () => {
  const view = display({ lines: { [segment.id]: segment } });
  expect(positions(view)).toEqual([[20, 20, 84, 20]]);
});

it('uses the current edge incidence for edge-only results and walls', () => {
  const edge = { ...segment, from: undefined, to: undefined, fromType: undefined, toType: undefined };
  const view = display({ lines: { [segment.id]: edge }, walls: { other: { ...edge, id: 'other', edgeId: 'border / 1', lineTarget: 'wall' } } });
  expect(positions(view)).toEqual([[20, 20, 84, 20], [84, 20, 84, 84]]);
});

it('does not draw a different element on a missing or ambiguous reference', () => {
  const view = display({
    lines: {
      absent: { ...segment, id: 'absent', edgeId: undefined, from: 'vertex-0-0' },
      ambiguous: { ...segment, id: 'ambiguous', edgeId: undefined, fromType: undefined, toType: undefined, lineTarget: undefined },
    },
    surfaces: { lost: { id: 'lost', cellId: 'cell-1-1', layer: 'answer', color: '#000000' } },
  });
  expect(view.querySelectorAll('line, rect, polygon')).toHaveLength(0);
});

it('never reinterprets a Topology result as Grid when its graph is absent', () => {
  const view = display({
    lines: { a: { ...segment, edgeId: undefined, from: 'vertex-0-0', to: 'vertex-0-1' } },
    numbers: { b: { id: 'b', cellId: 'cell-0-0', layer: 'answer', position: 'center', value: '5', size: 'large', color: 'black' } },
  }, true);
  expect(view.querySelectorAll('line, text')).toHaveLength(0);
});

it('draws both segments of a double bridge in independent trial and solver layers', () => {
  const line = { ...segment, style: 'double' as const };
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  const answer = { ...createEmptyElements(), lines: { [line.id]: line } };
  store.setState({ trialStage: 1, trialStack: [answer], showAnswerLayer: true });
  const trial = render(<PuzzleStoreProvider store={store}><svg><TrialStackLayer /></svg></PuzzleStoreProvider>).container;
  const solver = display(answer);
  for (const view of [trial, solver]) {
    const [a, b] = positions(view);
    expect(a[0]).toBe(20);
    expect(b[0]).toBe(20);
    expect(a[1]).not.toBe(b[1]);
    expect(a[1] + b[1]).toBe(40);
    expect(a[2]).toBe(84);
  }
});

it('looks up Grid edges on a board with asymmetric margins and never invents a key outside it', () => {
  const store = createPuzzleStore().useStore;
  const grid = { ...store.getState().grid, rows: 2, cols: 2, marginLeft: 2, marginTop: 1, marginRight: 0, marginBottom: 0 };
  const edgeId = gridEdgeAt(grid, 'v', 1, 3)!;
  const ids = [gridCellAt(grid, 0, 0), gridCellAt(grid, 0, 1)];
  expect(ids).toEqual(['cell-0-0', 'cell-0-1']);
  expect(gridEndpoints(grid, edgeId, 'cell')).toEqual(ids);
  expect(gridEndpoints(grid, edgeId, 'vertex')).toEqual([gridVertexAt(grid, 1, 3), gridVertexAt(grid, 2, 3)]);
  const edge = { ...segment, edgeId, lineTarget: 'cell' as const, from: undefined, to: undefined, fromType: undefined, toType: undefined };
  const points = resolveLinePoints(edge, { grid, topology: null, useTopology: false });
  expect(points?.map(p => p.id)).toEqual(ids);
  expect(gridCellAt(grid, 0, 2)).toBeUndefined();
  expect(gridEndpoints(grid, 'edge-v-1-30', 'cell')).toBeNull();
  expect(gridEndpoints(grid, gridEdgeAt(grid, 'v', 1, 4)!, 'cell')).toBeNull();
});

it('keeps saved edges and walls in trial mode when their record keys match', () => {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  const edge = { ...segment, from: undefined, to: undefined, fromType: undefined, toType: undefined };
  const saved = { ...createEmptyElements(), edges: { l0: edge }, walls: { l0: { ...edge, edgeId: 'border / 1' } } };
  store.setState({ trialStage: 1, trialStack: [saved], showAnswerLayer: true });
  const trial = render(<PuzzleStoreProvider store={store}><svg><TrialStackLayer /></svg></PuzzleStoreProvider>);
  expect(positions(trial.container)).toEqual([[20, 20, 84, 20], [84, 20, 84, 84]]);
});
