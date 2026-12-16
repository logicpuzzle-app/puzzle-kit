import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook } from '@testing-library/react';
import { NumericInput } from '../components/common/NumericInput';
import { GridSettingsDialog } from '../components/dialogs/GridSettingsDialog';
import { TextInputDialog } from '../components/dialogs/TextInputDialog';
import { NumberInputDialog } from '../components/dialogs/NumberInputDialog';
import { UrlImportModal } from '../components/modals/UrlImportModal';
import { createModalStore } from '../store/modalStore';
import { ModalStoreProvider } from '../store/modalStoreContext';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { useTextSymbolDialog } from '../hooks/useTextSymbolDialog';
import '../i18n';

afterEach(cleanup);

it.each(['Escape', 'Enter'])('handles %s once even when the numeric input loses focus', key => {
  const onChange = vi.fn();
  const view = render(<NumericInput value={4} onChange={onChange} max={10} />);
  const input = view.getByRole('textbox');
  input.focus();
  fireEvent.change(input, { target: { value: '12' } });
  fireEvent.keyDown(input, { key });
  expect(input).not.toHaveFocus();
  if (key === 'Escape') {
    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveValue('4');
  } else {
    expect(onChange).toHaveBeenCalledExactlyOnceWith(10);
  }
});

it('forgets obsolete numeric drafts and rejects malformed or non-finite input', () => {
  const onChange = vi.fn();
  const field = (value: number) => <NumericInput value={value} onChange={onChange} allowNull />;
  const view = render(field(2));
  const input = () => view.getByRole('textbox');
  fireEvent.change(input(), { target: { value: '6' } });
  view.rerender(field(9));
  view.rerender(field(2));
  expect(input()).toHaveValue('2');
  for (const value of ['10px', '1e1000', 'Infinity']) {
    fireEvent.change(input(), { target: { value } });
    fireEvent.blur(input());
    expect(input()).toHaveValue('2');
  }
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.change(input(), { target: { value: '' } });
  fireEvent.blur(input());
  expect(onChange).toHaveBeenCalledExactlyOnceWith(null);
});

it('reinitializes equal-valued text on a new target and on reopen, including IME state', () => {
  const submit = vi.fn();
  const dialog = (cellId: string, isOpen = true) => (
    <TextInputDialog cellId={cellId} isOpen={isOpen} onClose={vi.fn()} onSubmit={submit}
      textType="free" initialValue="元" />
  );
  const view = render(dialog('first'));
  const input = () => view.getByRole('textbox');
  fireEvent.compositionStart(input());
  fireEvent.change(input(), { target: { value: '仮' } });
  view.rerender(dialog('second'));
  expect(input()).toHaveValue('元');
  fireEvent.submit(input().closest('form')!);
  expect(submit).toHaveBeenCalledExactlyOnceWith({ value: '元', textType: 'free' });
  fireEvent.change(input(), { target: { value: '仮' } });
  view.rerender(dialog('second', false));
  view.rerender(dialog('second'));
  expect(input()).toHaveValue('元');
});

it('does not discard numeric drafts on equivalent candidate arrays or reuse them across cells', () => {
  const dialog = (cellId: string, initialCandidates?: number[]) => (
    <NumberInputDialog isOpen cellId={cellId} onClose={vi.fn()} onSubmit={vi.fn()}
      initialValue="1" initialCandidates={initialCandidates} />
  );
  const view = render(dialog('first', [3, 1]));
  const input = () => view.getByRole('textbox');
  fireEvent.change(input(), { target: { value: '5' } });
  view.rerender(dialog('first', [1, 3, 3]));
  expect(input()).toHaveValue('5');
  view.rerender(dialog('second', [3]));
  fireEvent.change(input(), { target: { value: '6' } });
  const candidates = [3];
  view.rerender(dialog('second', candidates));
  view.rerender(dialog('third', candidates));
  expect(input()).toHaveValue('1');
});

it('invalidates stale text callbacks after replacement and cancellation', () => {
  const store = createPuzzleStore().useStore;
  const { result } = renderHook(() => useTextSymbolDialog(store.getState()));
  act(() => result.current.handleTextClick({ cellId: 'cell-0-0', textType: 'free' }));
  const first = result.current.dialogProps;
  act(() => result.current.handleTextClick({ cellId: 'cell-0-0', textType: 'free' }));
  const second = result.current.dialogProps;
  act(() => first.onSubmit({ value: 'old', textType: 'free' }));
  act(() => second.onClose());
  act(() => second.onSubmit({ value: 'late', textType: 'free' }));
  expect(store.getState().canUndo()).toBe(false);
});

it('retains grid edits only during the current open session', () => {
  const store = createPuzzleStore().useStore;
  const dialog = (isOpen: boolean) => (
    <PuzzleStoreProvider store={store}><GridSettingsDialog isOpen={isOpen} onClose={vi.fn()} /></PuzzleStoreProvider>
  );
  const view = render(dialog(true));
  const rows = () => view.getAllByRole('spinbutton')[0];
  fireEvent.change(rows(), { target: { value: '4' } });
  expect(rows()).toHaveValue(4);
  view.rerender(dialog(false));
  view.rerender(dialog(true));
  expect(rows()).toHaveValue(store.getState().grid.rows);
  fireEvent.change(rows(), { target: { value: '6' } });
  act(() => store.getState().resizeGrid({ ...store.getState().grid, rows: 7 }));
  expect(rows()).toHaveValue(7);
});

it('discards cancelled URLs, closes on Escape and submits the fresh value once', () => {
  const store = createModalStore();
  const submit = vi.fn();
  const view = render(<ModalStoreProvider store={store}><UrlImportModal /></ModalStoreProvider>);
  const input = () => view.getByRole('textbox');
  act(() => store.getState().showUrlImport(submit));
  fireEvent.change(input(), { target: { value: 'discard' } });
  fireEvent.keyDown(input(), { key: 'Escape' });
  expect(view.queryByRole('textbox')).toBeNull();
  act(() => store.getState().showUrlImport(submit));
  expect(input()).toHaveValue('');
  fireEvent.change(input(), { target: { value: '  https://puzz.link/  ' } });
  fireEvent.submit(input().closest('form')!);
  expect(submit).toHaveBeenCalledExactlyOnceWith('https://puzz.link/');
  expect(view.queryByRole('textbox')).toBeNull();
});
