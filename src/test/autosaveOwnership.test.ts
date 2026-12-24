import { Blob } from 'node:buffer';
import { CompressionStream, DecompressionStream } from 'node:stream/web';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PersistenceManager, type PersistedState } from '../store/persistence';
import { createPuzzleStore } from '../store/puzzleStore';
import * as editor from '../utils/serialization';

const originalKey = 'puzzlekit_autosave';
const apiKey = 'puzzlekit_store_autosave';
const { grid, puzzle } = createPuzzleStore().useStore.getState();
const old: PersistedState = { version: '1.0.0', grid, puzzle };
const saveEditor = (title = 'editing') => editor.autoSave(grid, puzzle, { title });

beforeEach(() => {
  vi.useFakeTimers();
  // jsdom has no Blob.stream. Use the manager's JSON fallback here.
  vi.stubGlobal('CompressionStream', undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
});

it('keeps editor and store writes independent in either order, including an overlapping debounce', async () => {
  const api = new PersistenceManager();
  saveEditor();
  expect(await api.loadAutoSave()).toBeNull();
  api.clearAutoSave();
  expect(editor.loadAutoSave()?.metadata?.title).toBe('editing');
  api.autoSave(old);
  saveEditor('second');
  const bytes = localStorage.getItem(originalKey);
  await vi.runAllTimersAsync();
  expect(localStorage.getItem(originalKey)).toBe(bytes);
  expect((await api.loadAutoSave())?.puzzle).toEqual(old.puzzle);
  expect(editor.loadAutoSave()?.metadata?.title).toBe('second');
  editor.clearAutoSave();
  expect(editor.loadAutoSave()).toBeNull();
  expect((await api.loadAutoSave())?.puzzle).toEqual(old.puzzle);
  saveEditor('third');
  api.clearAutoSave();
  expect(await api.loadAutoSave()).toBeNull();
  expect(editor.loadAutoSave()?.metadata?.title).toBe('third');
});

it('does not recognize or remove a compressed editor file', async () => {
  const api = new PersistenceManager();
  saveEditor('x'.repeat(300_000));
  const bytes = localStorage.getItem(originalKey)!;
  expect(JSON.parse(bytes).encoding).toBeDefined();
  expect(await api.loadAutoSave()).toBeNull();
  api.clearAll();
  expect(localStorage.getItem(originalKey)).toBe(bytes);
  expect(editor.loadAutoSave()?.metadata?.title?.length).toBe(300_000);
});

for (const prefix of ['', 'json:']) {
  it(`rescues an old ${prefix || 'raw'} store document before the editor writes and never revives it`, async () => {
    const api = new PersistenceManager();
    const legacy = prefix + JSON.stringify(old);
    localStorage.setItem(originalKey, legacy);
    expect(editor.loadAutoSave()).toBeNull();
    editor.clearAutoSave();
    expect(localStorage.getItem(originalKey)).toBe(legacy);
    expect(await api.loadAutoSave()).toEqual(old);
    saveEditor();
    expect(editor.loadAutoSave()?.metadata?.title).toBe('editing');
    expect(localStorage.getItem(apiKey)).toBe(legacy);
    expect(await api.loadAutoSave()).toEqual(old);
    api.clearAutoSave();
    expect(await api.loadAutoSave()).toBeNull();
    expect(editor.loadAutoSave()?.metadata?.title).toBe('editing');
  });
}

it('prefers a newer store save and clears its old fallback even before the editor reopens', async () => {
  const api = new PersistenceManager();
  localStorage.setItem(originalKey, JSON.stringify(old));
  api.autoSave({ ...old, grid: { ...grid, rows: 11 } });
  await vi.runAllTimersAsync();
  expect((await api.loadAutoSave())?.grid.rows).toBe(11);
  api.clearAll();
  expect(await api.loadAutoSave()).toBeNull();
  expect(localStorage.getItem(originalKey)).toBeNull();
});

it('limits clearAll to store autosaves, slot entries and the slot index', async () => {
  const api = new PersistenceManager();
  saveEditor();
  editor.savePuzzleToList('example', grid, puzzle, { title: 'named' });
  for (const key of ['puzzlekit_language', 'puzzlekit_tool_settings', 'puzzlekit_slots_other', 'another_app']) {
    localStorage.setItem(key, 'keep');
  }
  const before = { ...localStorage };
  expect(await api.saveToSlot('autosave', old)).toBe(true);
  api.autoSave(old);
  await vi.runAllTimersAsync();
  expect(await api.loadFromSlot('autosave')).not.toBeNull();
  expect(await api.loadAutoSave()).not.toBeNull();
  api.clearAll();
  expect(await api.loadAutoSave()).toBeNull();
  expect(await api.loadFromSlot('autosave')).toBeNull();
  expect(api.getSlots()).toEqual([]);
  expect({ ...localStorage }).toEqual(before);
  expect(editor.loadPuzzleFromList('example')?.metadata?.title).toBe('named');
});

it('keeps reads and clears available at quota and avoids writing a test key', async () => {
  const api = new PersistenceManager();
  localStorage.setItem('__storage_test__', 'keep');
  expect(api.isAvailable()).toBe(true);
  expect(localStorage.getItem('__storage_test__')).toBe('keep');
  localStorage.setItem(originalKey, 'json:' + JSON.stringify(old));
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
  expect(await api.loadAutoSave()).toEqual(old);
  expect(() => saveEditor()).toThrow();
  expect(await api.loadAutoSave()).toEqual(old);
  api.clearAutoSave();
  expect(localStorage.getItem(originalKey)).toBeNull();
});

it('leaves the last good save intact when replacement fails', async () => {
  const api = new PersistenceManager();
  const legacy = JSON.stringify(old);
  localStorage.setItem(originalKey, legacy);
  const setItem = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function(this: Storage, key, value) {
    if (key === originalKey) throw new DOMException('full', 'QuotaExceededError');
    setItem.call(this, key, value);
  });
  expect(() => saveEditor()).toThrow();
  expect(localStorage.getItem(originalKey)).toBe(legacy);
  expect(await api.loadAutoSave()).toEqual(old);
});

it('distinguishes a real gzip store payload from a large editor JSON envelope', async () => {
  vi.stubGlobal('CompressionStream', CompressionStream);
  vi.stubGlobal('DecompressionStream', DecompressionStream);
  vi.stubGlobal('Blob', Blob);
  const api = new PersistenceManager();
  const gzip = 'gzip:' + gzipSync(JSON.stringify(old)).toString('base64');
  localStorage.setItem(originalKey, gzip);
  expect(editor.loadAutoSave()).toBeNull();
  expect(await api.loadAutoSave()).toEqual(old);
  editor.clearAutoSave();
  expect(localStorage.getItem(originalKey)).toBe(gzip);
  saveEditor('x'.repeat(300_000));
  expect(localStorage.getItem(apiKey)).toBe(gzip);
  expect(await api.loadAutoSave()).toEqual(old);
  api.clearAll();
  expect(editor.loadAutoSave()?.metadata?.title?.length).toBe(300_000);
});

it('leaves unknown and mixed documents in the old key alone on a store clear', async () => {
  const api = new PersistenceManager();
  for (const raw of ['{invalid', '{}', JSON.stringify({ ...old, state: puzzle }), JSON.stringify({ puzzle })]) {
    localStorage.setItem(originalKey, raw);
    expect(await api.loadAutoSave()).toBeNull();
    api.clearAll();
    expect(localStorage.getItem(originalKey)).toBe(raw);
  }
});
