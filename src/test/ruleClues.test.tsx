import { afterEach, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { NumberInputPanel } from '../components/panels/properties/NumberInputPanel';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { rectangularBoard } from '../constraints/helpers/rectangularBoard';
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

it.each(['nurikabe', 'numlin', 'nurimisaki', 'nanro'])('preserves a ? in %s through edits, undo and native reload', pid => {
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

it.each([
  ['heyawake', '2/2/o8010'], ['ayeheya', '2/2/o8010'], ['akichi', '2/2/o8201'],
  ['akichi', '6/6/lll199007rs11434g1g0'], ['nanro', '2/2/002.h'],
] as const)('round trips %s borders with separate padding and blank room runs', (pid, data) => {
  const url = `https://puzz.link/p?${pid}/${data}`;
  const { grid, state } = parsePuzzlinkUrl(url)!;
  expect(generatePuzzlinkUrl(pid, grid, state.problem)).toBe(url);
});

it('counts an unknown Nanro clue as a required number in its room', () => {
  const store = createRuleSession(constraintCatalog.getSchema('nanro')!).store;
  const { grid, state } = parsePuzzlinkUrl('https://puzz.link/p?nanro/2/2/002.h')!;
  store.getState().setGrid(grid);
  store.setState({ puzzle: state, useTopology: false });
  expect(store.getState().checkAnswer()).toMatchObject({ errors: [], undecided: true });
  const empty = parsePuzzlinkUrl('https://puzz.link/p?nanro/2/2/002i')!;
  store.setState({ puzzle: empty.state });
  expect(store.getState().checkAnswer()?.errors.map(e => e.ruleId)).toContain('nanro.count-not-too-low');
});

it('keeps unnumbered Akari walls separate from unoccupied cells and handles a clue of four', () => {
  const { grid, state } = parsePuzzlinkUrl('https://puzz.link/p?akari/3/3/.i4j')!;
  expect(Object.values(state.problem.surfaces)).toHaveLength(2);
  expect(Object.values(state.problem.numbers).map(n => n.value)).toEqual(['4']);
  const again = parsePuzzlinkUrl(generatePuzzlinkUrl('akari', grid, state.problem))!.state;
  expect(Object.values(again.problem.surfaces).map(s => s.cellId)).toEqual(
    Object.values(state.problem.surfaces).map(s => s.cellId));
  expect(again.problem.numbers).toEqual(state.problem.numbers);
});

it('treats a number entered without shading as an Akari wall and disallows a lamp on it', () => {
  const { store } = createRuleSession(constraintCatalog.getSchema('lightup')!);
  const { grid, state } = parsePuzzlinkUrl('https://puzz.link/p?akari/2/1/1g')!;
  state.problem.surfaces = {};
  const clue = Object.values(state.problem.numbers)[0];
  const other = rectangularBoard({ grid, topology: null, referenceMode: 'grid' })!.at(0, 1)!;
  store.getState().setGrid(grid);
  store.setState({ puzzle: state, useTopology: false });
  store.getState().setActiveLayer('answer');
  const lamp = { symbolType: 'circle', rotation: 0, size: 'large', color: '#000000', layer: 'answer' } as const;
  store.getState().addSymbol({ ...lamp, cellId: other.id });
  expect(store.getState().checkAnswer()?.complete).toBe(true);
  store.getState().addSymbol({ ...lamp, cellId: clue.cellId });
  expect(store.getState().checkAnswer()?.complete).toBe(false);
});
