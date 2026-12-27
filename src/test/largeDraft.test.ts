import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  clearEditorAutoSave, currentDraftKey, EDITOR_AUTO_SAVE, STORE_AUTO_SAVE, writeEditorAutoSave,
} from '../utils/autoSaveStorage';
import { draftKey, readDraft, releaseDraft, storeDraft } from '../utils/largeDraft';
import { loadLargeAutoSave } from '../utils/serialization';

// Control transaction order here. The production browser test covers the actual
// database, quota error, opaque references, reload and return to a small file.
vi.mock('../utils/largeDraft', async importOriginal => ({
  ...await importOriginal<typeof import('../utils/largeDraft')>(),
  storeDraft: vi.fn(), readDraft: vi.fn(), releaseDraft: vi.fn(),
}));

const huge = 'q'.repeat(512 * 1024);
const key = 'ab'.repeat(16);
const pointer = JSON.stringify({ format: 'puzzle-kit-editor-draft-v1', key });
const other = '{"grid":{},"state":{}}';
const quota = new DOMException('Storage full', 'QuotaExceededError');

function slowSave() {
  let finish!: (marker: string) => void;
  vi.mocked(storeDraft).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  return () => finish(pointer);
}

beforeEach(() => {
  localStorage.clear();
  const set = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, v) {
    if (v === huge) throw quota;
    set.call(this, k, v);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  localStorage.clear();
});

it('commits the editor pointer only after the draft and preserves the legacy slot', async () => {
  const legacy = 'json:{"grid":{},"puzzle":{}}';
  localStorage.setItem(EDITOR_AUTO_SAVE, legacy);
  const finish = slowSave();
  const pending = writeEditorAutoSave(huge);
  expect(storeDraft).toHaveBeenCalledWith(huge);
  expect(localStorage.getItem(EDITOR_AUTO_SAVE)).toBe(legacy);
  finish();
  await pending;
  expect(currentDraftKey()).toBe(key);
  expect(localStorage.getItem(STORE_AUTO_SAVE)).toBe(legacy);
  clearEditorAutoSave();
  expect(currentDraftKey()).toBeUndefined();
  expect(releaseDraft).toHaveBeenCalledWith(pointer);
  expect(localStorage.getItem(STORE_AUTO_SAVE)).toBe(legacy);
});

it.each(['clear', 'new save', 'edit', 'other tab'])('does not publish after %s', async event => {
  const finish = slowSave();
  let current = true;
  const pending = writeEditorAutoSave(huge, () => current);
  if (event === 'clear') clearEditorAutoSave();
  if (event === 'new save') writeEditorAutoSave(other);
  if (event === 'edit') current = false;
  if (event === 'other tab') localStorage.setItem(EDITOR_AUTO_SAVE, other);
  finish();
  if (event === 'other tab') await expect(pending).rejects.toThrow('changed');
  else await pending;
  expect(localStorage.getItem(EDITOR_AUTO_SAVE)).toBe(['clear', 'edit'].includes(event) ? null : other);
  expect(releaseDraft).toHaveBeenCalledWith(pointer);
});

it('retains the previous document if the transaction or pointer write fails', async () => {
  localStorage.setItem(EDITOR_AUTO_SAVE, other);
  vi.mocked(storeDraft).mockRejectedValueOnce(quota);
  await expect(writeEditorAutoSave(huge)).rejects.toBe(quota);
  expect(releaseDraft).not.toHaveBeenCalled();
  const finish = slowSave();
  const pending = writeEditorAutoSave(huge);
  vi.mocked(Storage.prototype.setItem).mockImplementationOnce(() => { throw quota; });
  finish();
  await expect(pending).rejects.toBe(quota);
  expect(localStorage.getItem(EDITOR_AUTO_SAVE)).toBe(other);
  expect(releaseDraft).toHaveBeenCalledWith(pointer);
});

it('keeps the existing alert path for small snapshots and storage denial', () => {
  vi.mocked(Storage.prototype.setItem).mockImplementationOnce(() => { throw quota; });
  expect(() => writeEditorAutoSave(other)).toThrow();
  vi.mocked(Storage.prototype.setItem).mockImplementationOnce(() => { throw new DOMException('Denied', 'SecurityError'); });
  expect(() => writeEditorAutoSave(huge)).toThrow();
  expect(storeDraft).not.toHaveBeenCalled();
});

it('does not interpret other local data, stale records or invalid documents as drafts', async () => {
  for (const raw of [null, 'json:' + pointer, 'gzip:x', '{"format":', other, pointer.replace(key, 'abc')]) {
    expect(draftKey(raw)).toBeUndefined();
  }
  localStorage.setItem(EDITOR_AUTO_SAVE, pointer);
  vi.mocked(readDraft).mockResolvedValueOnce('{"grid":{},"puzzle":{}}');
  await expect(loadLargeAutoSave(key)).rejects.toThrow('Invalid');
  vi.mocked(readDraft).mockResolvedValueOnce(other);
  const reading = loadLargeAutoSave(key);
  localStorage.setItem(EDITOR_AUTO_SAVE, other);
  await expect(reading).rejects.toThrow('changed');
});
