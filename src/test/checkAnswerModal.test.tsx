import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import board from '../../e2e/fixtures/nurimisaki-opaque-board.json';
import { CheckAnswerModal } from '../components/modals/CheckAnswerModal';
import i18n from '../i18n';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';

const original = i18n.language;
afterEach(async () => {
  cleanup();
  await i18n.changeLanguage(original);
});

it.each(['ja', 'en'])('shows one result on first and repeated checks in %s', async language => {
  await i18n.changeLanguage(language);
  const store = createPuzzleStore().useStore;
  store.getState().setActiveLayer('answer');
  expect(store.getState().importPuzzle(JSON.stringify(board))).toBe(true);
  const view = render(<PuzzleStoreProvider store={store}><CheckAnswerModal /></PuzzleStoreProvider>);
  for (const label of ['validation.correctOnce', 'validation.complete']) {
    act(() => { expect(store.getState().checkAnswer()?.complete).toBe(true); });
    expect(view.getByRole('status').textContent).toContain(i18n.t(label));
    expect(view.getAllByText(/^(?:正解(?:です)?[!！]|Correct!)$/)).toHaveLength(1);
    fireEvent.click(view.getByRole('button', { name: i18n.t('common.close') }));
    expect(view.queryByRole('status')).toBeNull();
  }
});
