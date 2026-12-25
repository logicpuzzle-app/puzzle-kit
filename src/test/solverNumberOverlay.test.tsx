import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { PuzzleCanvas } from '../components/canvas/PuzzleCanvas';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { createEmptyElements } from '../store/slices/elements/state';
import { gridCellAt } from '../utils/gridReferences';
import type { NumberElement } from '../types';

afterEach(cleanup);

function digit(id: string, cellId: string, value: string): NumberElement {
  return { id, cellId, value, position: 'center', size: 'large', layer: 'answer', color: '#0055aa' };
}

function board(topological = true) {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  const first = topological ? 'a|b' : gridCellAt(store.getState().grid, 0, 0)!;
  const next = topological ? 'cell-0-0' : gridCellAt(store.getState().grid, 0, 1)!;
  const answer = createEmptyElements();
  answer.numbers = {
    saved: digit('saved', first, '15'),
    other: digit('other', next, '3'),
    note: { ...digit('note', first, '8'), position: 'corner', cornerIndex: 1 },
  };
  const problem = createEmptyElements();
  problem.numbers.hint = { ...digit('hint', first, '7'), layer: 'problem', position: 'side', sideIndex: 0 };
  const trial = createEmptyElements();
  trial.numbers.base = digit('base', first, '4');
  trial.numbers.keep = digit('keep', next, '6');
  store.setState({
    puzzle: { ...store.getState().puzzle, problem, answer },
    trialStage: 1, trialStack: [trial], showAnswerLayer: true, showProblemLayer: true, useTopology: topological,
  });
  const { container } = render(<PuzzleStoreProvider store={store}><PuzzleCanvas /></PuzzleStoreProvider>);
  const text = (layer: string) => Array.from(container.querySelectorAll('.' + layer + ' text'), el => el.textContent);
  function solve(numbers: NumberElement[], partial = false) {
    const result = createEmptyElements();
    for (const num of numbers) result.numbers[num.id] = num;
    act(() => store.getState().enterSolverMode(partial
      ? { success: false, status: 'timeout', partialAnswer: result }
      : { success: true, status: 'solved', answer: result }));
  }
  return { first, next, store, text, container, solve };
}

it.each([true, false])('shows each solved center once and restores the answer and trials on exit, topology %s', topology => {
  const { store, text, first, next, solve } = board(topology);
  const original = store.getState();
  const snapshot = JSON.parse(original.exportPuzzle());
  expect(text('number-layer-answer')).toEqual(['15', '3', '8']);
  expect(text('trial-layer-0')).toEqual(['4', '6']);
  solve([digit('other', first, '15')], true);
  expect(text('solver-layer')).toEqual(['15']);
  expect(text('number-layer-answer')).toEqual(['3', '8']);
  expect(text('trial-layer-0')).toEqual(['6']);
  expect(text('number-layer-problem')).toEqual(['7']);
  solve([digit('saved', next, '12')]);
  expect(text('solver-layer')).toEqual(['12']);
  expect(text('number-layer-answer')).toEqual(['15', '8']);
  expect(text('trial-layer-0')).toEqual(['4']);
  expect(store.getState().puzzle).toBe(original.puzzle);
  expect(store.getState().trialStack).toBe(original.trialStack);
  expect(JSON.parse(store.getState().exportPuzzle()).state).toEqual(snapshot.state);
  act(() => store.getState().exitSolverMode());
  expect(text('solver-layer')).toEqual([]);
  expect(text('number-layer-answer')).toEqual(['15', '3', '8']);
  expect(text('trial-layer-0')).toEqual(['4', '6']);
});

it('follows the current cell center when the ID also belongs to a vertex and a record has the other cell ID', () => {
  const { store, text, first, next, container, solve } = board();
  const topology = store.getState().topology!;
  expect(topology.vertices.has(first)).toBe(true);
  const cell = topology.cells.get(first)!;
  solve([digit(next, first, '9')]);
  const x = () => Number(container.querySelector('.solver-layer text')?.getAttribute('x'));
  expect(x()).toBe(cell.center.x);
  act(() => store.getState().setGrid({ cellSize: store.getState().grid.cellSize + 18 }));
  const moved = store.getState().topology!.cells.get(first)!;
  expect(moved.center.x).not.toBe(cell.center.x);
  expect(text('solver-layer')).toEqual([]);
  solve([digit(next, first, '9')]);
  expect(x()).toBe(moved.center.x);
  expect(text('number-layer-answer')).toEqual(['3', '8']);
  solve([digit(first, 'cell-1-1', '9'), digit('missing', 'vertex-99-99', '8')]);
  expect(text('solver-layer')).toEqual([]);
  expect(text('number-layer-answer')).toEqual(['15', '3', '8']);
});

it('does not cover an answer with an ambiguous, empty or excluded solver value', () => {
  const { store, text, first, next, solve } = board();
  solve([digit('a', first, '2'), digit('b', first, '5'), digit('c', next, '')]);
  expect(text('solver-layer')).toEqual([]);
  expect(text('number-layer-answer')).toEqual(['15', '3', '8']);
  act(() => store.setState({ grid: { ...store.getState().grid, voidCells: [first] } }));
  solve([digit('value', first, '9')]);
  expect(text('solver-layer')).toEqual([]);
  expect(text('number-layer-answer')).toEqual(['15', '3', '8']);
});

it('leaves the center visible for a corner result and respects the answer visibility on exit', () => {
  const { store, text, first, solve } = board();
  solve([{ ...digit('aside', first, '2'), position: 'corner', cornerIndex: 2 }]);
  expect(text('solver-layer')).toEqual(['2']);
  expect(text('number-layer-answer')).toEqual(['15', '3', '8']);
  act(() => store.setState({ showAnswerLayer: false }));
  solve([digit('zero', first, '0')]);
  expect(text('solver-layer')).toEqual(['0']);
  expect(text('number-layer-answer')).toEqual([]);
  act(() => store.getState().exitSolverMode());
  expect(text('number-layer-answer')).toEqual([]);
  expect(text('trial-layer-0')).toEqual([]);
  act(() => store.setState({ showAnswerLayer: true }));
  expect(text('number-layer-answer')).toEqual(['15', '3', '8']);
});
