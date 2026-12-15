import { expect, it } from 'vitest';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { createPuzzleStore } from '../store/puzzleStore';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { givenShading } from '../constraints/inputProfile';

function board(pid: string) {
  const store = createPuzzleStore().useStore;
  const file = { ...fixture, state: { ...fixture.state, answer: {} } };
  expect(store.getState().importPuzzle(JSON.stringify(file))).toBe(true);
  store.getState().setCurrentSchemaId(pid);
  store.getState().setActiveLayer('problem');
  return store;
}

it.each(['nurikabe', 'fillomino', 'simpleloop', 'sudoku', 'yajilin'])('%s protects given shading in answers', pid => {
  const store = board(pid);
  const mode = givenShading(pid) === 'fixed' ? 'shade' : 'empty';
  expect(constraintCatalog.getSchema(pid)?.inputModes?.edit).toContain(mode);
  store.getState().setInputMode(mode);
  const { color } = store.getState().toolSettings;
  const mark = { cellId: 'A', layer: 'problem' as const, color };
  const id = store.getState().addSurface(mark);
  expect(id).toBeTruthy();
  store.getState().setActiveLayer('answer');
  expect(store.getState().addSurface({ ...mark, layer: 'answer' })).toBe('');
  expect(store.getState().addNumber({ ...fixture.state.problem.numbers.n0, layer: 'answer', cellId: mark.cellId,
    position: 'center', size: 'large', value: '2' })).toBe('');
  expect(store.getState().addSurface({ ...mark, layer: 'answer', cellId: 'a' })).toBeTruthy();
  store.getState().undo();
  expect(store.getState().puzzle.answer.surfaces).toEqual({});
  expect(store.getState().puzzle.problem.surfaces[id]).toMatchObject(mark);
});

it('locks a cell endpoint but still allows a vertex with the same key', () => {
  const store = board('yajilin');
  store.getState().addSurface({ cellId: 'a|b', layer: 'problem', color: '#000000' });
  store.getState().setActiveLayer('answer');
  const line = { from: 'a|b', layer: 'answer', color: '#222', style: 'solid', thickness: 'normal' } as const;
  expect(store.getState().addLine({ ...line, fromType: 'cell', to: 'A', toType: 'cell', lineTarget: 'cell' })).toBe('');
  expect(store.getState().addLine({ ...line, fromType: 'vertex', to: 'c', toType: 'vertex', lineTarget: 'edge' })).toBeTruthy();
});

it('protects numeric givens and leaves the unconstrained editor free', () => {
  const store = board('sudoku');
  expect(constraintCatalog.getSchema('sudoku')?.inputModes?.edit).toContain('border');
  const digit = { layer: 'answer', value: '2', cellId: 'a|b', color: '#000000', size: 'large', position: 'center' } as const;
  store.getState().setActiveLayer('answer');
  expect(store.getState().addNumber(digit)).toBe('');
  store.getState().setCurrentSchemaId(null);
  expect(store.getState().addNumber(digit)).toBeTruthy();
});
