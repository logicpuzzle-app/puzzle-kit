import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { test, expect } from './fixtures';
import { openPuzzleFile, savePuzzleFile } from './puzzle-file';
import type { PuzzleExport } from '../src/types';

const board = readFileSync(new URL('./fixtures/opaque-board-ids.json', import.meta.url));
const { grid, state: puzzle } = JSON.parse(board.toString()) as PuzzleExport;
const legacy = 'gzip:' + gzipSync(JSON.stringify({ version: '1.0.0', grid, puzzle })).toString('base64');

// Seed the origin without loading /rules/ first. A page init script would
// overwrite the editor's own autosave on the reload below.
test.use({
  storageState: async ({ baseURL }, provide) => {
    if (!baseURL) throw new Error('The autosave test needs an editor origin');
    await provide({
      cookies: [],
      origins: [{
        origin: new URL(baseURL).origin,
        localStorage: [{ name: 'puzzlekit_autosave', value: legacy }],
      }],
    });
  },
});

test('opening the editor preserves an existing legacy store autosave @production', async ({ page }) => {
  await page.goto('/master');
  await openPuzzleFile(page, board);
  const mark = page.locator('.surface-layer-problem polygon');
  await expect(mark).toHaveCount(1);
  const saved = await savePuzzleFile(page);
  const copy = () => page.evaluate(() => localStorage.getItem('puzzlekit_store_autosave'));
  await expect.poll(copy).toBe(legacy);
  await expect.poll(() => page.evaluate(() => {
    const raw = localStorage.getItem('puzzlekit_autosave');
    return !raw || raw.startsWith('gzip:') ? null : JSON.parse(raw).state;
  })).toEqual(saved.state);
  await page.reload();
  await expect(mark).toHaveCount(1);
  const reopened = await savePuzzleFile(page);
  expect(reopened.topologySettings).toEqual(saved.topologySettings);
  expect(reopened.state).toEqual(saved.state);
  expect(await copy()).toBe(legacy);
});
