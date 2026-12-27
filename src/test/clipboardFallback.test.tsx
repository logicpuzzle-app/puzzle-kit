import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ImportExportDialog } from '../components/dialogs/ImportExportDialog';
import { createPuzzleStore } from '../store/puzzleStore';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { createExportHandlers } from '../components/toolbar/menu/exportHandlers';
import { createModalStore } from '../store/modalStore';
import * as storage from '../modules/storage';
import { copyToClipboard } from '../utils/export';

const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const legacy = Object.getOwnPropertyDescriptor(document, 'execCommand');
const copy = vi.fn<(text: string) => Promise<void>>();
const fallback = vi.fn<(command: string) => boolean>();

beforeEach(() => {
  copy.mockReset().mockRejectedValue(new Error('Clipboard blocked'));
  fallback.mockReset().mockReturnValue(false);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copy } });
  Object.defineProperty(document, 'execCommand', { configurable: true, value: fallback });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard);
  else Reflect.deleteProperty(navigator, 'clipboard');
  if (legacy) Object.defineProperty(document, 'execCommand', legacy);
  else Reflect.deleteProperty(document, 'execCommand');
});

it.each([true, false])('reports the actual fallback result %s and removes its selected field', async ok => {
  const { container } = render(<input />);
  const field = container.querySelector('input')!;
  field.focus();
  let selected = '';
  fallback.mockImplementation(() => {
    const area = document.querySelector('textarea')!;
    selected = area.value.slice(area.selectionStart, area.selectionEnd);
    return ok;
  });
  expect(await copyToClipboard('URL only')).toBe(ok);
  expect(selected).toBe('URL only');
  expect(fallback).toHaveBeenCalledWith('copy');
  expect(document.querySelector('textarea')).toBeNull();
  expect(document.activeElement).toBe(field);
});

it.each(['select', 'command'])('cleans up when the fallback %s throws', async step => {
  const fail = () => { throw new Error('Unavailable'); };
  if (step === 'select') vi.spyOn(HTMLTextAreaElement.prototype, 'select').mockImplementation(fail);
  else fallback.mockImplementation(fail);
  try {
    await expect(copyToClipboard('text')).resolves.toBe(false);
    expect(document.querySelector('textarea')).toBeNull();
  } finally {
    document.querySelector('textarea')?.remove();
  }
});

it('skips the legacy command when writeText works', async () => {
  copy.mockResolvedValue(undefined);
  expect(await copyToClipboard('test')).toBe(true);
  expect(fallback).not.toHaveBeenCalled();
});

function dialogButton(name: 'Export' | 'Copy') {
  // Limit the accessibility check to this action. Resolving the name of
  // every format button twice can exhaust the test timeout in jsdom.
  const button = screen.getByText(name, { selector: 'button' });
  expect(button).toHaveRole('button');
  expect(button).toHaveAccessibleName(name);
  expect(button).toBeVisible();
  return button;
}

function dialog() {
  const store = createPuzzleStore().useStore;
  const { puzzle, grid } = store.getState();
  const view = (isOpen: boolean) => <PuzzleStoreProvider store={store}>
    <ImportExportDialog mode="export" isOpen={isOpen} puzzleState={puzzle} gridConfig={grid} onClose={() => {}} />
  </PuzzleStoreProvider>;
  const { rerender } = render(view(true));
  fireEvent.click(dialogButton('Export'));
  return { button: dialogButton('Copy'), show: (open: boolean) => rerender(view(open)) };
}

it('replaces the previous export or copy message with the result of each attempt', async () => {
  const { button } = dialog();
  fireEvent.click(button);
  expect(await screen.findByText('Failed to copy to clipboard')).toBeTruthy();
  expect(screen.queryByText(/generated!/)).toBeNull();
  fallback.mockReturnValueOnce(true);
  fireEvent.click(button);
  expect(await screen.findByText('URL copied to clipboard!')).toBeTruthy();
  expect(screen.queryByText('Failed to copy to clipboard')).toBeNull();
  fireEvent.click(button);
  expect(await screen.findByText('Failed to copy to clipboard')).toBeTruthy();
  expect(screen.queryByText('URL copied to clipboard!')).toBeNull();
});

it('ignores late completions after another attempt and after reopening the dialog', async () => {
  const { button, show } = dialog();
  let done!: () => void;
  const pending = () => new Promise<void>(resolve => { done = resolve; });
  copy.mockImplementationOnce(pending);
  fireEvent.click(button);
  fireEvent.click(button);
  await act(async () => done());
  expect(screen.queryByText('URL copied to clipboard!')).toBeNull();
  expect(screen.getByText('Failed to copy to clipboard')).toBeTruthy();
  copy.mockImplementationOnce(pending);
  fireEvent.click(button);
  show(false);
  show(true);
  await act(async () => done());
  expect(screen.queryByText('URL copied to clipboard!')).toBeNull();
});

it('keeps the share link when storage succeeds and clipboard access is denied', async () => {
  const state = createPuzzleStore().useStore.getState();
  const modalStore = createModalStore();
  const showLink = vi.fn();
  const save = vi.fn(async () => ({ id: 'test', url: '/?id=test', createdAt: new Date() }));
  vi.spyOn(storage, 'getDefaultStorageAdapter').mockReturnValue({
    name: 'memory', isAvailable: () => true, save,
    load: async () => null, generateUrl: () => '/?id=test', parseUrl: () => 'test',
  });
  const handlers = createExportHandlers({ ...state, modalStore, setActiveMenu: () => {}, t: key => key });
  await handlers.handleShareUrl(showLink, () => {});
  expect(save).toHaveBeenCalledOnce();
  expect(showLink).toHaveBeenCalledWith('/?id=test', false);
  expect(modalStore.getState().alertModal.isOpen).toBe(false);
});
