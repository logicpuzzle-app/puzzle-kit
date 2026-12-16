import { afterEach, expect, it } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { createModalStore, useModalStore as modalDefault } from '../store/modalStore';
import { createPuzzleStore, usePuzzleStore as puzzleDefault } from '../store/puzzleStore';
import { ModalStoreProvider, useModalStore, useModalStoreApi } from '../store/modalStoreContext';
import { PuzzleStoreProvider, usePuzzleStore, usePuzzleStoreApi } from '../store/puzzleStoreContext';

afterEach(cleanup);

function Probe({ label }: { label: string }) {
  const rows = usePuzzleStore(state => state.grid.rows);
  const alert = useModalStore(state => state.alertModal);
  const puzzle = usePuzzleStoreApi();
  const modal = useModalStoreApi();
  expect(usePuzzleStore()).toBe(puzzle.getState());
  expect(useModalStore()).toBe(modal.getState());
  return <output aria-label={label}>{rows} / {alert.isOpen ? alert.message : 'closed'}</output>;
}

it('updates only the selected puzzle and dialog, including when a provider changes', () => {
  const a = createPuzzleStore().useStore, b = createPuzzleStore().useStore;
  const one = createModalStore(), two = createModalStore();
  a.getState().newPuzzle({ rows: 5, cols: 7 });
  b.getState().newPuzzle({ rows: 9, cols: 4 });
  const editor = (store: typeof a) => (
    <PuzzleStoreProvider store={a}>
      <ModalStoreProvider store={one}>
        <Probe label="outer" />
        <PuzzleStoreProvider store={store}>
          <ModalStoreProvider store={two}>
            <Probe label="inner" />
          </ModalStoreProvider>
        </PuzzleStoreProvider>
      </ModalStoreProvider>
    </PuzzleStoreProvider>
  );

  const view = render(editor(b));
  act(() => { two.getState().showAlert({ title: 'Alert', message: 'inside' }); });
  expect(screen.getByLabelText('outer')).toHaveTextContent('5 / closed');
  expect(screen.getByLabelText('inner')).toHaveTextContent('9 / inside');

  view.rerender(editor(a));
  act(() => { b.getState().newPuzzle({ rows: 8, cols: 4 }); });
  expect(screen.getByLabelText('inner')).toHaveTextContent('5 / inside');
  expect(screen.getByLabelText('outer')).toHaveTextContent('5 / closed');
});

it('keeps the public default stores when no provider is present', () => {
  function Defaults() {
    expect(usePuzzleStoreApi()).toBe(puzzleDefault);
    expect(useModalStoreApi()).toBe(modalDefault);
    return null;
  }
  render(<Defaults />);
});
