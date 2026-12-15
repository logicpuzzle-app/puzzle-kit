import { afterEach, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { FreeLineList } from '../components/panels/properties/FreeLineList';
import '../i18n';

afterEach(cleanup);

it('extends a line selection from the same record after reversing the sort', () => {
  const store = createPuzzleStore().useStore;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  store.getState().setActiveLayer('answer');
  const view = render(<PuzzleStoreProvider store={store}><FreeLineList /></PuzzleStoreProvider>);
  fireEvent.click(view.getByRole('checkbox'));
  const rows = () => view.container.querySelectorAll('.select-none');
  expect(rows().length).toBeGreaterThan(2);
  fireEvent.click(rows()[0]);
  const anchor = store.getState().highlightedLineIds[0];
  expect(anchor).toBeDefined();
  fireEvent.click(view.getByTitle(/Sort by row|行優先/));
  fireEvent.click(rows()[0], { shiftKey: true });
  expect(store.getState().highlightedLineIds).toContain(anchor);
  expect(store.getState().highlightedLineIds).toHaveLength(rows().length);
});
function setup(merged = false) {
  const store = createPuzzleStore().useStore;
  const load = () => {
    expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
    store.getState().setActiveLayer('answer');
  };
  load();
  const view = render(<PuzzleStoreProvider store={store}><FreeLineList /></PuzzleStoreProvider>);
  const toggle = () => fireEvent.click(view.getByRole('checkbox'));
  if (!merged) toggle();
  const rows = () => Array.from(view.container.querySelectorAll('.select-none'));
  const selected = () => store.getState().highlightedLineIds;
  return { store, view, toggle, rows, selected, load };
}

it.each(['delete', 'document', 'layer', 'store'])('drops an invalid anchor after a %s change', change => {
  const { store, view, rows, selected, load } = setup();
  fireEvent.click(rows().at(-1)!);
  const anchor = selected()[0];
  let current = store;
  if (change === 'delete') act(() => store.getState().removeLine(anchor));
  if (change === 'document') act(load);
  if (change === 'layer') {
    const p = store.getState().puzzle;
    const lines = Object.fromEntries(Object.entries(p.answer.lines).map(([id, line]) => [id, { ...line, layer: 'problem' as const }]));
    act(() => {
      store.setState({ puzzle: { ...p, problem: { ...p.problem, lines } } });
      store.getState().setActiveLayer('problem');
    });
  }
  if (change === 'store') {
    current = createPuzzleStore().useStore;
    current.getState().importPuzzle(JSON.stringify(fixture));
    current.getState().setActiveLayer('answer');
    view.rerender(<PuzzleStoreProvider store={current}><FreeLineList /></PuzzleStoreProvider>);
  }
  expect(rows().length).toBeGreaterThan(2);
  fireEvent.click(rows()[0], { shiftKey: true });
  expect(current.getState().highlightedLineIds).toHaveLength(1);
  expect(current.getState().highlightedLineIds).not.toContain(anchor);
});

it('anchors a single record inside a merged row but does not guess after a merged row splits', () => {
  const { rows, selected, toggle } = setup();
  const count = rows().length;
  fireEvent.click(rows().at(-1)!);
  const last = selected()[0];
  toggle();
  expect(rows().length).toBeLessThan(count);
  fireEvent.click(rows()[0], { shiftKey: true });
  expect(selected()).toContain(last);
  fireEvent.click(rows()[0]);
  fireEvent.click(rows()[0]);
  expect(selected().length).toBeGreaterThan(1);
  toggle();
  fireEvent.click(rows().at(-1)!, { shiftKey: true });
  expect(selected()).toHaveLength(1);
});

it('keeps the original end through repeated range edits, toggles and sorting', () => {
  const { rows, selected, view } = setup();
  fireEvent.click(rows()[0]);
  const first = selected()[0];
  fireEvent.click(rows()[2], { ctrlKey: true });
  expect(selected()).toHaveLength(2);
  fireEvent.click(rows()[0], { metaKey: true });
  expect(selected()).not.toContain(first);
  fireEvent.click(rows()[0]);
  fireEvent.click(rows()[3], { shiftKey: true });
  expect(selected()).toHaveLength(4);
  fireEvent.click(rows()[1], { shiftKey: true });
  expect(selected()).toHaveLength(2);
  fireEvent.click(view.getByTitle(/Sort by row|行優先/));
  fireEvent.click(rows()[1], { shiftKey: true });
  expect(selected()).toHaveLength(rows().length - 1);
  expect(selected()).toContain(first);
});
