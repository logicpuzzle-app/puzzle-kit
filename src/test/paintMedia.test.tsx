import type { ChangeEvent } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { TranslateFn } from '../components/paint/types';
import { usePaintMedia } from '../hooks/paint/usePaintMedia';
import { createPuzzleStore } from '../store/puzzleStore';

const getDocument = vi.hoisted(() => vi.fn());
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, getDocument }));

class DelayedReader {
  static readonly LOADING = 1;
  static reads: DelayedReader[] = [];
  readyState = 1;
  abort = vi.fn();
  onload?: (event: { target: { result: string } }) => void;
  onerror?: () => void;
  readAsDataURL() {
    DelayedReader.reads.push(this);
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

function input(name: string, bytes = Promise.resolve(new ArrayBuffer(1))) {
  const type = name.endsWith('.png') ? 'image/png' : 'application/pdf';
  const target = { files: [{ name, type, arrayBuffer: () => bytes }], value: name };
  return { target } as unknown as ChangeEvent<HTMLInputElement>;
}

function pdf() {
  const render = vi.fn(() => ({ promise: Promise.resolve(), cancel: vi.fn() }));
  const getPage = vi.fn(async (n: number) => ({
    getViewport: ({ scale }: { scale: number }) => ({ width: 100 * n * scale, height: 100 * scale }),
    render,
  }));
  const doc = { getPage, numPages: 2 };
  const task = { promise: Promise.resolve(doc), destroy: vi.fn(async () => {}) };
  getDocument.mockReturnValueOnce(task);
  return { task, doc, render };
}

function setup() {
  const setGrid = vi.fn();
  const showAlert = vi.fn();
  const grid = { ...createPuzzleStore().useStore.getState().grid, backgroundOpacity: 0.3 };
  const hook = renderHook(() => usePaintMedia({
    t: ((key: string) => key) as TranslateFn,
    grid, setGrid, showAlert, fileInputRef: { current: null },
  }));
  const select = (name: string) => act(async () => {
    await hook.result.current.handleImageSelect(input(name));
  });
  return { ...hook, setGrid, showAlert, select };
}

beforeEach(() => {
  getDocument.mockReset();
  DelayedReader.reads = [];
  vi.stubGlobal('FileReader', DelayedReader);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (this: HTMLCanvasElement) {
    return `image-${this.width}`;
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('keeps the last selection even when an earlier callback was already queued', async () => {
  const { select, setGrid, showAlert } = setup();
  await select('red.png');
  const first = DelayedReader.reads[0];
  const late = first.onload!;
  const error = first.onerror;
  await select('blue.png');
  act(() => {
    DelayedReader.reads[1].onload!({ target: { result: 'blue' } });
    late({ target: { result: 'red' } });
    error?.();
  });
  expect(setGrid.mock.calls).toEqual([[expect.objectContaining({ backgroundImage: 'blue', backgroundOpacity: 0.3 })]]);
  expect(first.abort).toHaveBeenCalledOnce();
  expect(showAlert).not.toHaveBeenCalled();
});

it.each(['remove', 'unmount'])('ignores a late image after %s', async action => {
  const { result, select, setGrid, unmount } = setup();
  await select('old.png');
  const reader = DelayedReader.reads[0];
  const late = reader.onload!;
  if (action === 'remove') act(() => result.current.handleRemoveImage());
  else unmount();
  act(() => late({ target: { result: 'old' } }));
  expect(setGrid).toHaveBeenCalledTimes(action === 'remove' ? 1 : 0);
  expect(reader.abort).toHaveBeenCalledOnce();
});

it('does not start PDF work after the dialog closed during arrayBuffer()', async () => {
  const { result, showAlert } = setup();
  const bytes = deferred<ArrayBuffer>();
  const event = input('old.pdf', bytes.promise);
  let loading!: Promise<void>;
  act(() => { loading = result.current.handleImageSelect(event); });
  expect(event.target.value).toBe('');
  act(() => result.current.closePdfImport());
  await act(async () => { bytes.resolve(new ArrayBuffer(1)); await loading; });
  expect(getDocument).not.toHaveBeenCalled();
  expect(showAlert).not.toHaveBeenCalled();
  expect(result.current.pdfLoading).toBe(false);
});

it('keeps the replacement dialog loading when the old PDF worker rejects', async () => {
  const { result, showAlert } = setup();
  const old = deferred<never>();
  const destroy = vi.fn(async () => {});
  getDocument.mockReturnValueOnce({ promise: old.promise, destroy });
  const bytes = deferred<ArrayBuffer>();
  pdf();
  let stale!: Promise<void>;
  let current!: Promise<void>;
  await act(async () => { stale = result.current.handleImageSelect(input('stale.pdf')); });
  act(() => { current = result.current.handleImageSelect(input('new.pdf', bytes.promise)); });
  await act(async () => { old.reject(new Error('cancelled')); await stale; });
  expect(result.current.pdfLoading).toBe(true);
  expect(result.current.pdfImportOpen).toBe(true);
  expect(showAlert).not.toHaveBeenCalled();
  expect(destroy).toHaveBeenCalledOnce();
  await act(async () => { bytes.resolve(new ArrayBuffer(1)); await current; });
  expect(result.current.selectedPdfCount).toBe(2);
});

it.each(['preview', 'import'])('cancels PDF %s rendering when replaced by an image', async stage => {
  const { select, result, setGrid, showAlert } = setup();
  const { task, render } = pdf();
  if (stage === 'import') await select('one.pdf');
  const pending = deferred<void>();
  const cancel = vi.fn();
  render.mockReturnValueOnce({ promise: pending.promise, cancel });
  let work!: Promise<void>;
  await act(async () => {
    work = stage === 'preview' ? result.current.handleImageSelect(input('one.pdf')) : result.current.handlePdfImport();
  });
  await select('blue.png');
  act(() => DelayedReader.reads[0].onload!({ target: { result: 'blue' } }));
  await act(async () => { pending.resolve(); await work; });
  expect(result.current.pdfImportOpen).toBe(false);
  expect(result.current.pdfPages).toEqual([]);
  expect(result.current.pdfImagePages).toEqual([]);
  expect(setGrid).toHaveBeenCalledOnce();
  expect(setGrid).toHaveBeenCalledWith(expect.objectContaining({ backgroundImage: 'blue' }));
  expect(cancel).toHaveBeenCalledOnce();
  expect(task.destroy).toHaveBeenCalledOnce();
  expect(showAlert).not.toHaveBeenCalled();
});

it('commits each imported page once, preserves it on cancel and frees the worker', async () => {
  const { select, result, setGrid, showAlert } = setup();
  const { task } = pdf();
  await select('one.pdf');
  act(() => result.current.clearPdfPages());
  await act(() => result.current.handlePdfImport());
  expect(showAlert).toHaveBeenCalledOnce();
  act(() => result.current.selectAllPdfPages());
  await act(async () => { await Promise.all([result.current.handlePdfImport(), result.current.handlePdfImport()]); });
  expect(setGrid).toHaveBeenCalledOnce();
  expect(task.destroy).toHaveBeenCalledOnce();
  expect(result.current.currentPdfPage?.pageNumber).toBe(1);
  act(() => result.current.handlePdfPageSelect(2));
  expect(setGrid).toHaveBeenCalledTimes(2);
  expect(setGrid).toHaveBeenLastCalledWith({ backgroundImage: 'image-200' });
  const replacement = pdf();
  await select('two.pdf');
  act(() => result.current.closePdfImport());
  expect(replacement.task.destroy).toHaveBeenCalledOnce();
  expect(result.current.currentPdfPage?.pageNumber).toBe(2);
  act(() => result.current.handlePdfPageIndexChange(-1));
  expect(setGrid).toHaveBeenLastCalledWith({ backgroundImage: 'image-100' });
});

it('releases a still-open document on unmount', async () => {
  const { select, unmount } = setup();
  const { task } = pdf();
  await select('open.pdf');
  unmount();
  expect(task.destroy).toHaveBeenCalledOnce();
});

it('reports a current image failure once without overwriting the board', async () => {
  const { select, showAlert, setGrid } = setup();
  await select('broken.png');
  const reader = DelayedReader.reads[0];
  const late = reader.onload!;
  act(() => {
    reader.onerror?.();
    late({ target: { result: 'broken' } });
  });
  expect(showAlert).toHaveBeenCalledOnce();
  expect(setGrid).not.toHaveBeenCalled();
});

it('imports the selected subset in document order and can retry a failed render', async () => {
  const { select, result, setGrid, showAlert } = setup();
  const { render, task } = pdf();
  await select('pages.pdf');
  act(() => result.current.togglePdfPage(1));
  render.mockImplementationOnce(() => { throw new Error('unavailable'); });
  await act(() => result.current.handlePdfImport());
  expect(showAlert).toHaveBeenCalledOnce();
  expect(result.current.pdfImporting).toBe(false);
  expect(result.current.selectedPdfCount).toBe(1);
  expect(setGrid).not.toHaveBeenCalled();
  await act(() => result.current.handlePdfImport());
  expect(result.current.pdfImagePages).toEqual([{ pageNumber: 2, dataUrl: 'image-200' }]);
  expect(task.destroy).toHaveBeenCalledOnce();
  expect(setGrid).toHaveBeenCalledOnce();
});

it('resets the dialog and releases a broken PDF without touching the board', async () => {
  const { select, result, setGrid, showAlert } = setup();
  const { task, doc } = pdf();
  doc.getPage.mockRejectedValueOnce(new Error('bad page'));
  await select('bad.pdf');
  expect(showAlert).toHaveBeenCalledOnce();
  expect(result.current.pdfImportOpen).toBe(false);
  expect(result.current.pdfLoading).toBe(false);
  expect(task.destroy).toHaveBeenCalledOnce();
  expect(setGrid).not.toHaveBeenCalled();
});
