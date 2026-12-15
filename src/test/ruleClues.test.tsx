import { afterEach, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { NumberInputPanel } from '../components/panels/properties/NumberInputPanel';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { createRuleSession } from '../rule-kit/session';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { generatePuzzlinkUrl } from '../utils/puzzlinkExporter';
import { parsePuzzlinkUrl } from '../utils/penpaCompat';
import { nurikabeSolverAdapter } from '../solver/adapters/nurikabe';
import '../i18n';

afterEach(cleanup);

function setup(pid: string) {
  const { store } = createRuleSession(constraintCatalog.getSchema(pid)!);
  store.getState().setInputMode('number');
  store.getState().setNumberSelection({ row: 0, col: 0 });
  const view = render(<PuzzleStoreProvider store={store}><NumberInputPanel /></PuzzleStoreProvider>);
  return { store, button: (name: string) => view.getByRole('button', { name, exact: true }) };
}

it.each(['nurikabe', 'numlin', 'nurimisaki'])('preserves a ? in %s through edits, undo and native reload', pid => {
  const { store, button } = setup(pid);
  const numbers = () => Object.values(store.getState().puzzle.problem.numbers);
  fireEvent.click(button('?'));
  expect(numbers()).toHaveLength(1);
  const original = numbers()[0];
  expect(original.value).toBe('?');
  fireEvent.click(button('3'));
  expect(numbers()).toEqual([{ ...original, value: '3' }]);
  fireEvent.click(button('?'));
  expect(numbers()).toEqual([original]);
  act(() => { store.getState().undo(); });
  expect(numbers()).toEqual([{ ...original, value: '3' }]);
  act(() => { store.getState().redo(); });
  act(() => { expect(store.getState().importPuzzle(store.getState().exportPuzzle())).toBe(true); });
  expect(numbers()).toEqual([original]);
});

it('does not enable unknown clues for standard Sudoku', () => {
  const { store, button } = setup('sudoku');
  expect(button('?')).toBeDisabled();
  expect(store.getState().puzzle.problem.numbers).toEqual({});
});

it('preserves a ? in the problem passed to cspuz; the numeric-only fallback fails explicitly', async () => {
  const url = 'https://puzz.link/p?nurikabe/5/5/g5k2o.k3g';
  const { grid, state } = parsePuzzlinkUrl(url)!;
  expect(Object.values(state.problem.numbers).map(n => n.value)).toEqual(['5', '2', '?', '3']);
  expect(generatePuzzlinkUrl('nurikabe', grid, state.problem)).toBe(url);
  expect((await nurikabeSolverAdapter.solve(grid, state.problem)).status).toBe('error');
});
