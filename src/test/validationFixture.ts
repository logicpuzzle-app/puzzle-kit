import { expect } from 'vitest';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { mashuSchema } from '../constraints/schemas/mashu';
import { runDataDrivenValidation } from '../constraints/validators';
import { createPuzzleStore } from '../store/puzzleStore';
import { createEmptyElements } from '../store/slices/elements/state';
import type { PuzzleState, SymbolElement, SurfaceElement, NumberElement } from '../types';

/** Deliberately non-unique across kinds. The key resembling the Grid origin
 * actually belongs to the upper right, and the bottom cells differ by case. */
export function validationFixture() {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  const { grid, topology } = store.getState();
  const puzzle: PuzzleState = { problem: createEmptyElements(), answer: createEmptyElements() };
  const ctx = { grid, puzzle, topology: topology!, referenceMode: 'topology' as const };
  function run(...checks: string[]) {
    const schema = { ...mashuSchema, pid: 'example', problem: [], answer: [],
      validation: checks.map(id => ({ ...mashuSchema.validation[0], id, defaultOn: true,
        pzpr: { checklist: [id], failcodes: [id] } })) };
    return runDataDrivenValidation(puzzle, grid, schema, {}, ctx.topology, ctx.referenceMode);
  }
  return { ctx, run, ...puzzle };
}

export function symbol(cellId: string, symbolType = 'circle', layer: 'problem' | 'answer' = 'problem'): SymbolElement {
  return { id: 'symbol', cellId, pointType: 'cell', layer, symbolType, color: '#000', rotation: 0, size: 'large' };
}
export function shade(cellId: string, layer: 'problem' | 'answer' = 'answer'): SurfaceElement {
  return { id: 'shade', cellId, displayMode: 'fill', color: '#000000', layer };
}
export function clue(cellId: string, value: string): NumberElement {
  return { id: 'clue', cellId, value, layer: 'problem', position: 'center', size: 'medium', color: '#000' };
}
