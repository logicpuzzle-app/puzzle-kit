import { describe, expect, it } from 'vitest';
import { workerBoard } from '../solver/workerBoard';
import { createPuzzleStore } from '../store/puzzleStore';
import { createEmptyElements } from '../store/slices/elements/state';
import { gridCellAt, gridEdgeAt } from '../utils/gridReferences';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';

function load() {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  return store;
}

describe('worker board scope', () => {
  it('translates problem and both answer layers using typed references without editing the source', () => {
    const store = load();
    const source = store.getState();
    const view = workerBoard(source);
    expect(view.problem.numbers.n0.cellId).toBe(gridCellAt(view.grid, 0, 0));
    expect(source.puzzle.problem.numbers.n0.cellId).toBe('a|b');
    const answer = createEmptyElements();
    answer.lines.l = { id: 'l', lineTarget: 'edge', edgeId: gridEdgeAt(view.grid, 'h', 0, 0),
      style: 'solid', color: '#111', thickness: 'normal', layer: 'answer' };
    answer.numbers.n = { ...view.problem.numbers.n0, id: 'n', cellId: gridCellAt(view.grid, 0, 1)!, layer: 'answer' };
    const result = view.result({ success: true, status: 'solved', answer, partialAnswer: answer });
    for (const layer of [result.answer, result.partialAnswer]) {
      expect(layer!.lines.l).toMatchObject({ edgeId: 'a|b', from: 'a|b', to: 'c', fromType: 'vertex', toType: 'vertex' });
      expect(layer!.numbers.n.cellId).toBe('cell-0-0');
    }
    expect(answer.lines.l.edgeId).toBe(gridEdgeAt(view.grid, 'h', 0, 0));
    expect(view.matches(store.getState())).toBe(true);
    const invalid = { ...answer, lines: { l: { ...answer.lines.l, edgeId: 'a|b' } } };
    expect(() => view.result({ success: true, answer: invalid })).toThrow();
  });

  it('invalidates the view on graph, mode, schema or problem replacement even at identical dimensions', () => {
    const source = load().getState();
    const view = workerBoard(source);
    const other = load().getState();
    expect(view.matches({ ...source, topology: other.topology })).toBe(false);
    expect(view.matches({ ...source, useTopology: false })).toBe(false);
    expect(view.matches({ ...source, currentSchemaId: 'other' })).toBe(false);
    expect(view.matches({ ...source, puzzle: other.puzzle })).toBe(false);
    expect(view.matches({ ...source, grid: other.grid })).toBe(false);
  });
});
