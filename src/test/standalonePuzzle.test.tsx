import { StrictMode, type ReactNode } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useStandalonePuzzle } from '../hooks/useStandalonePuzzle';
import * as storage from '../modules/storage';
import { createPuzzleStore } from '../store/puzzleStore';
import type { PuzzleExport } from '../types';
import { resolveBoardPoint } from '../utils/lineReferences';
import { generateShareUrl } from '../utils/serialization';
import oldQuery from '../../e2e/fixtures/legacy-icon-hex-query.txt?raw';
import hex from '../../e2e/fixtures/legacy-icon-hex.json';
import triangle from '../../e2e/fixtures/legacy-icon-triangle.json';
import opaque from '../../e2e/fixtures/opaque-board-ids.json';

const legacy = hex as PuzzleExport;
const original = JSON.stringify(triangle);
const master = 'puzzlekit_autosave';
function open(editor = true) {
  const store = createPuzzleStore().useStore;
  const view = renderHook(() => useStandalonePuzzle(store, editor), {
    wrapper: ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>,
  });
  return { store, view, state: store.getState };
}
function link(file: PuzzleExport, path = '/edit/') {
  history.replaceState({ host: 'preserved' }, '', path);
  const href = file === legacy ? oldQuery.trim() :
    generateShareUrl(file.grid, file.state, file.metadata, file.topologySettings, file.constraintSettings);
  history.replaceState(history.state, '', href + '&lang=en#example');
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  sessionStorage.clear();
  localStorage.clear();
  history.replaceState(null, '', '/');
});

it('keeps independent documents when returning to an entry and leaves the master autosave alone', () => {
  localStorage.setItem(master, original);
  link(legacy);
  const first = open();
  expect(first.state().puzzle).toEqual(hex.state);
  expect(first.state().useTopology).toBe(true);
  expect(history.state.host).toBe('preserved');
  expect(location.search + location.hash).toBe('?lang=en#example');
  expect(sessionStorage.length).toBe(1);
  const entry = history.state;
  act(() => {
    first.state().clearLayer('answer');
    first.state().toggleAnswerLayer();
    window.dispatchEvent(new Event('pagehide'));
  });
  first.view.unmount();
  link(triangle as PuzzleExport);
  const second = open();
  expect(second.state().grid.gridType).toBe('triangle');
  expect(sessionStorage.length).toBe(2);
  second.view.unmount();
  history.replaceState(entry, '', '/edit/?lang=en#example');
  const next = open();
  expect(next.state().puzzle.problem).toEqual(first.state().puzzle.problem);
  expect(next.state().puzzle.answer.surfaces).toEqual({});
  expect(next.state().showAnswerLayer).toBe(false);
  expect(next.state().canUndo()).toBe(false);
  expect(next.state().topology!.cells).toEqual(first.state().topology!.cells);
  expect(localStorage.getItem(master)).toBe(original);
  next.view.unmount();
  history.replaceState(null, '', '/edit/');
  expect(open().state().grid.gridType).toBe('triangle');
});

it('saves an edited fresh board on a timer, including its graph and constraint settings', () => {
  vi.useFakeTimers();
  history.replaceState(null, '', '/play/');
  const first = open(false);
  expect(sessionStorage.length).toBe(0);
  act(() => {
    first.state().setGrid({ rows: 4, cols: 5 });
    first.state().setCurrentSchemaId('sudoku');
    first.state().setValidationOverride('custom/rule', false);
    vi.advanceTimersByTime(550);
  });
  expect(sessionStorage.length).toBe(1);
  const next = open(false);
  expect(next.state().grid).toMatchObject({ rows: 4, cols: 5 });
  expect(next.state().currentSchemaId).toBe('sudoku');
  expect(next.state().validationOverrides).toEqual(first.state().validationOverrides);
  expect(next.state().topology!.cells).toEqual(first.state().topology!.cells);
  expect(localStorage.getItem(master)).toBeNull();
});

it('treats entry scope, missing data and broken native graphs as failures without substituting a different puzzle', () => {
  localStorage.setItem(master, original);
  link(legacy);
  open().view.unmount();
  const key = sessionStorage.key(0)!;
  const entry = history.state;
  for (const [url, editor] of [['/play/', false], ['/edit/', false]] as const) {
    history.replaceState(entry, '', url);
    const other = open(editor);
    expect(other.view.result.current.failure).toBe('load');
    expect(other.state().grid.gridType).toBe('square');
    other.view.unmount();
  }
  const snapshot = JSON.parse(sessionStorage.getItem(key)!);
  delete snapshot.file.topologySettings.topology;
  for (const value of [JSON.stringify(snapshot), '{', null]) {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
    const broken = open();
    expect(broken.view.result.current.failure).toBe('load');
    expect(broken.state().grid.gridType).toBe('square');
    expect(sessionStorage.getItem(key)).toBe(value);
    broken.view.unmount();
  }
  expect(localStorage.getItem(master)).toBe(original);
});

it('keeps the source URL and removes a new orphan if history fails, then retries with the latest edits', () => {
  link(legacy);
  const url = location.href;
  const historyWrite = vi.spyOn(history, 'replaceState').mockImplementation(() => { throw new DOMException('denied'); });
  const { state, view } = open();
  expect(view.result.current.failure).toBe('save');
  expect(sessionStorage.length).toBe(0);
  expect(location.href).toBe(url);
  act(() => state().clearLayer('answer'));
  historyWrite.mockRestore();
  act(() => view.result.current.retry());
  expect(view.result.current.failure).toBeNull();
  expect(location.search).toBe('?lang=en');
  expect(open().state().puzzle.answer.surfaces).toEqual({});
});

it('keeps the last saved copy after quota failure and retries after storage returns', () => {
  link(legacy);
  const { state, view } = open();
  const key = sessionStorage.key(0)!;
  const before = sessionStorage.getItem(key);
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('quota'); });
  act(() => {
    state().clearLayer('problem');
    window.dispatchEvent(new Event('pagehide'));
  });
  expect(view.result.current.failure).toBe('save');
  expect(sessionStorage.getItem(key)).toBe(before);
  write.mockRestore();
  act(() => view.result.current.retry());
  expect(view.result.current.failure).toBeNull();
  expect(open().state().puzzle.problem.surfaces).toEqual({});
});

it('does not clear an invalid explicit link or use the master autosave instead', () => {
  localStorage.setItem(master, original);
  history.replaceState(null, '', '/edit/?p=');
  expect(open().view.result.current.failure).toBe('load');
  expect(location.search).toBe('?p=');
  expect(sessionStorage.length).toBe(0);
});

it.each(['success', 'missing', 'edited', 'unmounted', 'navigated'])('isolates async shared ID responses (%s)', async test => {
  const result = { id: 'shared', data: legacy };
  let resolve!: (value: typeof result | null) => void;
  const promise = new Promise<typeof result | null>(done => { resolve = done; });
  const load = vi.fn(() => promise);
  vi.spyOn(storage, 'getDefaultStorageAdapter').mockReturnValue({
    name: 'memory', isAvailable: () => true, load, save: async () => { throw new Error('read only'); },
    generateUrl: () => '/?id=shared', parseUrl: () => 'shared',
  });
  localStorage.setItem(master, original);
  history.replaceState(null, '', '/edit/?id=shared&lang=ja#name');
  const { state, view } = open();
  if (test === 'edited') act(() => state().setGrid({ rows: 7, cols: 4 }));
  if (test === 'unmounted') view.unmount();
  if (test === 'navigated') history.replaceState(null, '', '/play/?id=other');
  await act(async () => { resolve(test === 'missing' ? null : result); await promise; });
  expect(load).toHaveBeenCalledExactlyOnceWith('shared');
  if (test === 'success') {
    expect(state().grid.gridType).toBe('hex');
    expect(location.search + location.hash).toBe('?lang=ja#name');
    view.unmount();
    expect(open().state().puzzle).toEqual(hex.state);
  } else {
    expect(state().grid.gridType).toBe('square');
    if (test === 'edited') expect(state().grid).toMatchObject({ rows: 7, cols: 4 });
    expect(location.search).toContain('id=');
    expect(sessionStorage.length).toBe(0);
  }
  expect(localStorage.getItem(master)).toBe(original);
});

it.each(['same', 'renamed', 'moved', 'collision', 'unresolved'])('uses recorded geometry and kind across a draft reload (%s)', variant => {
  const file = structuredClone(opaque) as PuzzleExport;
  const settings = file.topologySettings!;
  const mark = file.state.problem.surfaces.zL;
  let graph = JSON.stringify(settings.topology);
  if (variant === 'renamed') {
    graph = graph.replaceAll('"co"', '"plain!"');
    mark.cellId = 'plain!';
  }
  if (variant === 'moved') {
    graph = graph.replaceAll('"co"', '"swap"').replaceAll('"cell-with-no-coordinates"', '"co"')
      .replaceAll('"swap"', '"cell-with-no-coordinates"');
  }
  if (variant === 'collision') graph = graph.replaceAll('"corner:alpha"', '"co"');
  if (variant === 'unresolved') mark.cellId = 'cell-0-0';
  settings.topology = JSON.parse(graph);
  link(file);
  const first = open();
  expect(first.view.result.current.failure).toBeNull();
  first.view.unmount();
  const { state, view } = open();
  expect(view.result.current.failure).toBeNull();
  expect(state().puzzle.problem.surfaces.zL.cellId).toBe(mark.cellId);
  const point = resolveBoardPoint(mark.cellId, 'cell', state());
  if (variant === 'unresolved') expect(point).toBeNull();
  else expect(point?.position).toEqual({ x: variant === 'moved' ? 105 : 55, y: 60 });
  if (variant === 'collision') expect(resolveBoardPoint(mark.cellId, 'vertex', state())?.position).toEqual({ x: 20, y: 20 });
});

it('compresses a large native draft without changing the graph or referenced records', () => {
  history.replaceState(null, '', '/edit/');
  const { state, view } = open();
  act(() => {
    state().setGrid({ rows: 26, cols: 27 });
    const cell = [...state().topology!.cells.values()].find(c => c.center.x > 100 && c.center.y > 100)!;
    state().addSurface({ layer: 'problem', cellId: cell.id, color: '#000000' });
    window.dispatchEvent(new Event('pagehide'));
  });
  expect(view.result.current.failure).toBeNull();
  expect(Object.keys(state().puzzle.problem.surfaces)).toHaveLength(1);
  expect(JSON.parse(sessionStorage.getItem(sessionStorage.key(0)!)!).encoding).toBeDefined();
  view.unmount();
  const next = open();
  expect(next.state().puzzle).toEqual(state().puzzle);
  expect(next.state().topology!.cells).toEqual(state().topology!.cells);
});

it('flushes when a phone hides the app, but ignores pointer-only changes', () => {
  link(legacy);
  const { state, view } = open();
  const write = vi.spyOn(Storage.prototype, 'setItem');
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  const hide = () => document.dispatchEvent(new Event('visibilitychange'));
  act(() => { state().setCanvasState({ panX: 33 }); hide(); });
  expect(write).not.toHaveBeenCalled();
  act(() => { state().clearLayer('answer'); hide(); });
  expect(write).toHaveBeenCalledTimes(1);
  view.unmount();
  expect(open().state().puzzle.answer.surfaces).toEqual({});
});

it('retains the link and board when the browser denies access to session storage', () => {
  link(legacy);
  const before = location.href;
  const denied = vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
    throw new DOMException('unavailable', 'SecurityError');
  });
  const { state, view } = open();
  expect(state().puzzle).toEqual(hex.state);
  expect(view.result.current.failure).toBe('save');
  expect(location.href).toBe(before);
  denied.mockRestore();
  act(() => view.result.current.retry());
  expect(view.result.current.failure).toBeNull();
  expect(open().state().puzzle).toEqual(hex.state);
});
