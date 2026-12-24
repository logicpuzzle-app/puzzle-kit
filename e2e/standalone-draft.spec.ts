import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const query = readFileSync(new URL('./fixtures/legacy-icon-hex-query.txt', import.meta.url), 'utf8').trim();
const file = JSON.parse(readFileSync(new URL('./fixtures/legacy-icon-hex.json', import.meta.url), 'utf8'));

const marks = (page: Page, layer: string) => page.locator('#puzzle-canvas .surface-layer-' + layer + ' polygon');
async function expectShared(page: Page) {
  await expect(marks(page, 'problem')).toHaveCount(1);
  await expect(marks(page, 'answer')).toHaveCount(1);
  await expect(page.getByRole('alert').filter({ hasText: 'Could not' })).toHaveCount(0);
}

test('editor and player keep separate edits across an immediate reload in two tabs @production', async ({ page, context }) => {
  const player = await context.newPage();
  for (const [tab, path] of [[page, '/edit/'], [player, '/play/']] as const) {
    await tab.goto(path + query + '&lang=en#example');
    await expectShared(tab);
    await expect(tab).toHaveURL(url => url.search === '?lang=en' && url.hash === '#example');
    expect(await tab.evaluate(() => localStorage.getItem('puzzlekit_autosave'))).toBeNull();
  }
  await page.getByRole('button', { name: 'Clear Problem Layer', exact: true }).click();
  await expect(marks(page, 'problem')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expectShared(page);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(marks(page, 'problem')).toHaveCount(0);
  await page.reload();
  await expect(marks(page, 'answer')).toHaveCount(1);
  await expect(marks(page, 'problem')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();

  await expectShared(player);
  await player.getByRole('button', { name: 'Clear Answer Layer', exact: true }).click();
  await expect(marks(player, 'answer')).toHaveCount(0);
  await player.reload();
  await expect(marks(player, 'problem')).toHaveCount(1);
  await expect(marks(player, 'answer')).toHaveCount(0);

  await page.reload();
  await expect(marks(page, 'answer')).toHaveCount(1);
  await expect(marks(page, 'problem')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('puzzlekit_autosave'))).toBeNull();
  await player.close();
});

test('a failed tab write keeps the link usable, offers a native download and retries @production', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('retry')) return;
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (this === sessionStorage && !this.getItem('retry') && key.startsWith('puzzlekit_tab_v1_')) {
        throw new DOMException('Storage full', 'QuotaExceededError');
      }
      write.call(this, key, value);
    };
  });
  await page.goto('/edit/' + query);
  const alert = page.getByRole('alert').filter({ hasText: 'Could not save in this tab' });
  await expect(alert).toBeVisible();
  await expect(page).toHaveURL(url => url.search === query);
  await expect(marks(page, 'problem')).toHaveCount(1);
  await expect(marks(page, 'answer')).toHaveCount(1);
  const [download] = await Promise.all([page.waitForEvent('download'),
    alert.getByRole('button', { name: 'Download current puzzle' }).click()]);
  const data = JSON.parse(readFileSync(await download.path(), 'utf8'));
  expect(data.state).toEqual(file.state);
  expect(data.topologySettings.topology).toBeDefined();
  await page.evaluate(() => sessionStorage.setItem('retry', '1'));
  await alert.getByRole('button', { name: 'Retry' }).click();
  await expect(page).toHaveURL(url => !url.search);
  await expectShared(page);
  await page.reload();
  await expectShared(page);
});

test('temporary rule workspaces leave the standalone entry and its native file alone @production', async ({ page }) => {
  await page.goto('/play/' + query);
  await expectShared(page);
  const draft = () => page.evaluate(() =>
    Object.entries(sessionStorage).filter(([name]) => name.startsWith('puzzlekit_tab_v1_')));
  const before = await draft();
  expect(before).toHaveLength(1);

  await page.goto('/rules/?rule=rule-0008');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.getByRole('button', { name: 'Play example', exact: true }).click();
  const modes = page.locator('.rule-workspace-bar');
  await modes.getByRole('button', { name: 'Editor', exact: true }).click();
  await page.getByRole('button', { name: 'Clear Problem Layer', exact: true }).click();
  await modes.getByRole('button', { name: 'Player', exact: true }).click();
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  expect(await draft()).toEqual(before);
  expect(await page.evaluate(() => localStorage.getItem('puzzlekit_autosave'))).toBeNull();
});
