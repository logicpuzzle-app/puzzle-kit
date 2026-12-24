import { expect, it } from 'vitest';
import { createEmptyState } from '../store/slices/types';
import { optimizePuzzleStateForExport, restorePuzzleStateFromExport } from '../utils/puzzleExport';

it('round-trips layers and keeps board references separate from record keys', () => {
  const puzzle = createEmptyState();
  const target = 'cell-2-1';
  for (const layer of ['problem', 'answer'] as const) {
    const elements = puzzle[layer];
    elements.surfaces = { ['__proto__']: { id: '__proto__', cellId: target, layer, color: '#123' } };
    elements.vertexSurfaces = { v: { id: 'v', vertexId: target, layer, color: '#abc' } };
  }
  puzzle.problem.rowClues = { arbitrary: { row: 2, values: [1, 2] } };
  puzzle.problem.colClues = { opaque: { col: 0, values: [0] } };
  puzzle.problem.tapaClues = { ring: { cellId: target, values: [1, '?'] } };
  const snapshot = structuredClone(puzzle);
  const file = optimizePuzzleStateForExport(puzzle);
  expect(puzzle).toEqual(snapshot);
  for (const layer of ['problem', 'answer'] as const) {
    expect(file[layer].surfaces['__proto__']).not.toHaveProperty('layer');
    expect(file[layer].vertexSurfaces?.v).not.toHaveProperty('layer');
  }
  const restored = restorePuzzleStateFromExport(JSON.parse(JSON.stringify(file)));
  expect(restored).toEqual(snapshot);
});

it('uses the containing layer for legacy directional clues and leaves the input untouched', () => {
  const source = {
    answer: {
      directionalClues: {
        old: { id: 'digit', cellId: 'outer-A', direction: 1, value: 7, layer: 'problem' },
      },
    },
  } as const;
  const result = restorePuzzleStateFromExport(source);
  expect(result.answer).not.toHaveProperty('directionalClues');
  expect(result.answer.numbers.digit).toMatchObject({
    id: 'digit', cellId: 'outer-A', value: '7', layer: 'answer', direction: 1,
  });
  expect(source.answer.directionalClues.old.layer).toBe('problem');
});
