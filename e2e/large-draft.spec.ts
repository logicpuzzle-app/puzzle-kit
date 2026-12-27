import { test, expect } from './fixtures';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import type { PuzzleExport } from '../src/types';
import { openPuzzleFile, savePuzzleFile } from './puzzle-file';

const small = JSON.parse(readFileSync(new URL('./fixtures/opaque-board-ids.json', import.meta.url), 'utf8')) as PuzzleExport;
const fingerprint = (board: PuzzleExport) => createHash('sha256').update(JSON.stringify([
  board.grid, board.state, board.topologySettings, board.constraintSettings,
])).digest('hex');

test('large editor draft survives real quota and a small replacement retires it @production', async ({ page }, info) => {
  await page.goto('/master');
  const source = structuredClone(small);
  source.grid = { ...source.grid, rows: 72, cols: 72, cellSize: 24 };
  source.state.problem = structuredClone(source.state.answer);
  source.topologySettings = { useTopology: false, topologyPreset: 'square', topologyIntensity: 0.5 };
  await openPuzzleFile(page, Buffer.from(JSON.stringify(source)));
  await expect(page.locator('.square-grid-background rect').first()).toHaveAttribute('width', String(72 * 24));
  const file = await savePuzzleFile(page);
  const topology = file.topologySettings!.topology!;
  const chosen = topology.cells.filter(([, cell]) => cell.row === 1 && cell.col === 2);
  expect(chosen).toHaveLength(1);
  file.topologySettings!.useTopology = true;
  file.state.problem.numbers.color = { ...small.state.problem.numbers.color, cellId: chosen[0][0], value: '35' };
  // Reserve space for the pointer but not a second large graph. This is an
  // isolated context. Keep all app data, including any earlier autosave.
  await page.evaluate(() => {
    for (let n = 0; n < 256; n++) {
      try { localStorage.setItem('qa-space-' + n, 'x'.repeat(65536)); }
      catch (error) {
        if (!(error instanceof DOMException) || error.name !== 'QuotaExceededError' || n === 0) throw error;
        localStorage.removeItem('qa-space-' + (n - 1));
        return;
      }
    }
    throw new Error('Storage pressure was not reached');
  });
  await openPuzzleFile(page, Buffer.from(JSON.stringify(file)));
  const mark = page.locator('.number-layer-problem');
  await expect(mark).toContainText('35');
  const expected = fingerprint(await savePuzzleFile(page));
  const current = () => page.evaluate(() => localStorage.getItem('puzzlekit_autosave'));
  await expect.poll(current).toContain('puzzle-kit-editor-draft-v1');
  const marker = await current();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.reload();
  await expect(mark).toContainText('35');
  expect(fingerprint(await savePuzzleFile(page))).toBe(expected);
  expect(await current()).toBe(marker);
  await page.screenshot({ path: info.outputPath('large-draft-restored.png') });
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) if (key.startsWith('qa-space-')) localStorage.removeItem(key);
  });
  await openPuzzleFile(page, Buffer.from(JSON.stringify(small)));
  await expect.poll(current).toContain('"value":"17"');
  await expect.poll(() => page.evaluate(() => new Promise<number>((resolve, reject) => {
    const open = indexedDB.open('puzzle-kit-editor-drafts');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const count = db.transaction('documents').objectStore('documents').count();
      count.onsuccess = () => resolve(count.result);
      count.onerror = () => reject(count.error);
      db.close();
    };
  }))).toBe(0);
  await page.reload();
  await expect(mark).toContainText('17');
  expect((await savePuzzleFile(page)).state).toEqual(small.state);
});

test('a missing large draft allows manual export without overwriting its pointer @production', async ({ page }, info) => {
  await page.goto('/master');
  const pointer = JSON.stringify({ format: 'puzzle-kit-editor-draft-v1', key: '1'.repeat(32) });
  await page.evaluate(value => localStorage.setItem('puzzlekit_autosave', value), pointer);
  await page.reload();
  const error = page.getByRole('alert');
  await expect(error).toContainText('Could not open');
  await error.getByRole('button', { name: 'Retry' }).click();
  await expect(error).toContainText('Could not open');
  await page.screenshot({ path: info.outputPath('draft-load-retry.png') });
  await error.getByRole('button', { name: 'Open without automatic saving' }).click();
  await expect(error).toContainText('Automatic saving is off');
  await page.clock.install();
  await openPuzzleFile(page, Buffer.from(JSON.stringify(small)));
  await expect(page.locator('.number-layer-problem')).toContainText('17');
  await page.clock.runFor(3000);
  expect((await savePuzzleFile(page)).state).toEqual(small.state);
  expect(await page.evaluate(() => localStorage.getItem('puzzlekit_autosave'))).toBe(pointer);
  await page.screenshot({ path: info.outputPath('manual-preserves-draft.png') });
});

test('a fresh editor and player can read the large master draft without claiming it @production', async ({ page, context }) => {
  await page.goto('/');
  const marker = await page.evaluate(({ bytes }) => new Promise<string>((resolve, reject) => {
    const open = indexedDB.open('puzzle-kit-editor-drafts', 1);
    open.onerror = () => reject(open.error);
    open.onupgradeneeded = () => open.result.createObjectStore('documents');
    open.onsuccess = () => {
      const db = open.result;
      const key = '2'.repeat(32);
      const tx = db.transaction('documents', 'readwrite');
      tx.objectStore('documents').add(bytes, key);
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => {
        const raw = JSON.stringify({ format: 'puzzle-kit-editor-draft-v1', key });
        localStorage.setItem('puzzlekit_autosave', raw);
        resolve(raw);
      };
      db.close();
    };
  }), { bytes: JSON.stringify(small) });
  const player = await context.newPage();
  for (const [tab, path] of [[page, '/edit/'], [player, '/play/']] as const) {
    await tab.goto(path);
    await expect(tab.locator('.number-layer-problem')).toContainText('17');
    await expect(tab.getByRole('alert')).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Clear Problem Layer', exact: true }).click();
  await expect(page.locator('.number-layer-problem text')).toHaveCount(0);
  await expect(player.locator('.number-layer-problem')).toContainText('17');
  await page.goto('/master');
  await expect(page.locator('.number-layer-problem')).toContainText('17');
  expect((await savePuzzleFile(page)).state).toEqual(small.state);
  expect(await page.evaluate(() => localStorage.getItem('puzzlekit_autosave'))).toBe(marker);
});

test('interrupted draft reads and invalid share URLs cannot overwrite the saved document @production', async ({ page }) => {
  const marker = JSON.stringify({ format: 'puzzle-kit-editor-draft-v1', key: '3'.repeat(32) });
  await page.goto('/');
  await page.evaluate(value => localStorage.setItem('puzzlekit_autosave', value), marker);
  await page.clock.install();
  await page.goto('/master?p=invalid');
  await expect(page.getByRole('button', { name: 'File', exact: true })).toBeVisible();
  await page.clock.runFor(3200);
  const current = () => page.evaluate(() => localStorage.getItem('puzzlekit_autosave'));
  expect(await current()).toBe(marker);

  // Hold just the request for this database. Other IndexedDB users in the
  // browser context are unaffected. Fail it after the manual page has opened.
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name, version) {
      if (name !== 'puzzle-kit-editor-drafts') return open.call(this, name, version);
      const request = { error: new DOMException('Unavailable') } as IDBOpenDBRequest;
      addEventListener('test-reject-draft', () => request.onerror?.(new Event('error')));
      return request;
    };
  });
  await page.goto('/master');
  await expect(page.getByRole('status')).toContainText('Opening your saved board');
  await page.getByRole('button', { name: 'Open without automatic saving' }).click();
  await openPuzzleFile(page, Buffer.from(JSON.stringify(small)));
  await expect(page.locator('.number-layer-problem')).toContainText('17');
  await page.evaluate(() => { dispatchEvent(new Event('test-reject-draft')); });
  await page.clock.runFor(3200);
  await expect(page.getByRole('alert')).toContainText('Automatic saving is off');
  expect(await current()).toBe(marker);
});
