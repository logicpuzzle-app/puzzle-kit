import { expect, it } from 'vitest';
import { ringClueFile } from '../../e2e/fixtures/ringClueFile';
import { lattice } from '../constraints/helpers/lattice';
import { readRuns, ringClues } from '../constraints/helpers/runClues';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { solverBoard } from '../rule-kit/solverBoard';
import { createPuzzleStore } from '../store/puzzleStore';
import { createEmptyState } from '../store/slices/types';
import type { TapaClue } from '../types';

function project(clue: Omit<TapaClue, 'cellId'>) {
  return fromFile(JSON.stringify(ringClueFile(clue)));
}

function fromFile(encoded: string) {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(encoded)).toBe(true);
  const { grid, problem } = solverBoard(store.getState());
  return prepareRuleBoard([{ type: 'tool', tool: 'ring-runs' }, { type: 'output', layer: 'shade' }], grid, problem)
    .request.puzzle.cells;
}

it('keeps an explicit run whole at the solver boundary even if its digits would fit separately', () => {
  for (const values of [[11], ['１１'], ['1,1'], ['１ １'], ['1?'], [1, ''], [1, 0], [7, '?'], [], ['9']]) {
    expect(() => project({ values })).toThrow(/clue/);
  }
  for (const values of [null, '11', [null, 1], [[1], 1], [true], [{ value: 1 }]]) {
    expect(() => project({ values, value: '11' } as TapaClue)).toThrow(/clue/);
  }
});

it('sends a sequence, preserving repeated lengths, unknowns and legacy scalar labels', () => {
  for (const clue of [{ values: [1, 1] }, { values: ['１', '1'] }, { value: '１１' }, { value: 11 }]) {
    expect(project(clue)).toEqual(['seq:1', 'seq:1,1', 'seq:1', null, null, null, null, null, null]);
  }
  expect(project({ values: ['？', 5] })[1]).toBe('seq:?,5');
  expect(project({ values: [0] })[1]).toBe('seq:0');
  expect(project({ values: [8] })[1]).toBe('seq:8');
  expect(readRuns('１１', 'ring-runs', 8)).toEqual([1, 1]);
  expect(readRuns('11', 'outside-runs', 11)).toEqual([11]);
});

it('resolves the current cell even if its key is shared with a vertex or has moved', () => {
  const file = ringClueFile({ values: [1, 1] });
  const key = JSON.stringify(file.state.problem.tapaClues.hint.cellId);
  const vertex = JSON.stringify(file.topologySettings!.topology!.vertices[0][0]);
  const encoded = JSON.stringify(file);
  const collision = encoded.replaceAll(key, vertex);
  expect(fromFile(collision)).toEqual(fromFile(encoded));

  // Relabel two cells in the board, leaving the problem references unchanged.
  const center = file.topologySettings!.topology!.cells.find(([, c]) => c.index?.[0] === 1 && c.index[1] === 1)!;
  const other = JSON.stringify(center[0]);
  file.topologySettings = JSON.parse(JSON.stringify(file.topologySettings)
    .replaceAll(key, '"temporary"').replaceAll(other, key).replaceAll('"temporary"', other));
  expect(fromFile(JSON.stringify(file))).toEqual(['seq:1', null, 'seq:1', null, 'seq:1,1', null, null, null, null]);
});

it('rejects duplicate hints, unknown cell references and vertex-only keys', () => {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(ringClueFile({ values: [1, 1] })))).toBe(true);
  const s = store.getState();
  const b = lattice({ ...s, referenceMode: 'topology' })!;
  const id = b.cell(0, 1)!.id;
  const layer = createEmptyState().problem;
  const clues = (key: string) => {
    layer.tapaClues = { other: { cellId: key, values: [1, 1] } };
    return ringClues(b, new Map(), layer);
  };
  expect(clues(id)?.get(id)).toEqual([1, 1]);
  expect(ringClues(b, new Map([[id, '11']]), layer)).toBeNull();
  const vertex = [...s.topology!.vertices.keys()].find(key => !b.cells.has(key))!;
  expect(clues(vertex)).toBeNull();
  expect(clues('unknown')).toBeNull();
});
