import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

function linkFile(root: string, target: string, name: string) {
  return {
    name: 'tree.variants.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      format: 'puzzle-kit/rule-variants', version: 1, root, base: [],
      nodes: [{ id: 'rv-link', name, target }],
    })),
  };
}

test('discarding a stale draft cannot delete changes from another tab', async ({ page, context }) => {
  await context.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  const route = '/rules?rule=rule-0008&branch=';
  await page.goto(route);
  const current = page.locator('.rule-variants');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await expect(current).toContainText('Changes are saved in this browser');
  page.on('dialog', dialog => dialog.accept());
  const save = (name: string) =>
    current.locator('input[type=file]').setInputFiles(linkFile('rule-0008', 'rule-0009', name));
  await save('Earlier');
  await expect(current.getByRole('button', { name: 'Earlier' })).toBeVisible();
  const other = await context.newPage();
  try {
    await other.goto(route);
    const stale = other.locator('.rule-variants');
    await expect(other.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await expect(stale.getByRole('button', { name: 'Earlier' })).toBeVisible();
    await save('Later');
    await expect(current.getByRole('button', { name: 'Later' })).toBeVisible();
    other.once('dialog', dialog => dialog.accept());
    await stale.getByRole('button', { name: 'Discard draft' }).click();
    await expect(stale.getByRole('status')).toContainText('source has changed');
    await other.reload();
    await expect(stale.getByRole('button', { name: 'Later' })).toBeVisible();
  } finally {
    await other.close();
  }
});

test('two tabs cannot create a cycle by saving opposite links to different rules', async ({ page, context }) => {
  await context.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  const other = await context.newPage();
  try {
    for (const [tab, root] of [[page, 'rule-0008'], [other, 'rule-0009']] as const) {
      tab.on('dialog', dialog => dialog.accept());
      await tab.goto('/rules?rule=' + root + '&branch=');
      await expect(tab.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
      await expect(tab.locator('.rule-variants')).toContainText('Changes are saved in this browser');
    }
    const first = page.locator('.rule-variants');
    const second = other.locator('.rule-variants');
    const out = linkFile('rule-0008', 'rule-0009', 'Forward');
    const back = linkFile('rule-0009', 'rule-0008', 'Return');
    await first.locator('input[type=file]').setInputFiles(out);
    await expect(first.getByRole('button', { name: 'Forward' })).toBeVisible();
    await second.locator('input[type=file]').setInputFiles(back);
    await expect(second.getByRole('status')).toContainText('cycle', { timeout: 7500 });
    await expect(second.getByRole('button', { name: 'Discard draft' })).toHaveCount(0);
    await page.reload();
    await expect(first.getByRole('button', { name: 'Forward' })).toBeVisible();
    await first.getByRole('button', { name: 'Discard draft' }).click();
    await expect(first.getByRole('button', { name: 'Forward' })).toHaveCount(0);
    await second.locator('input[type=file]').setInputFiles(back);
    await expect(second.getByRole('button', { name: 'Return', exact: true })).toBeVisible();
    await other.reload();
    await expect(second.getByRole('button', { name: 'Return', exact: true })).toBeVisible();
    await expect(second.getByRole('alert')).toHaveCount(0);
  } finally {
    await other.close();
  }
});

// Read or seed only this test's isolated browser context.
function localDrafts(page: Page, drafts: unknown[] = []) {
  return page.evaluate(async files => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('puzzle-kit-rule-variants', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<unknown[]>((resolve, reject) => {
        const tx = db.transaction('drafts', files.length ? 'readwrite' : 'readonly');
        tx.onabort = () => reject(tx.error);
        const store = tx.objectStore('drafts');
        for (const file of files) store.put(file);
        const read = store.getAll();
        tx.oncomplete = () => resolve(read.result);
      });
    } finally { db.close(); }
  }, drafts);
}

test('an unreadable draft does not hide or prevent saving valid trees', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=rule-0008&branch=');
  const panel = page.locator('.rule-variants');
  const button = (name: string) => panel.getByRole('button', { name, exact: true });
  await expect(panel).toContainText('Changes are saved in this browser');
  const original = JSON.parse(linkFile('rule-0008', 'rule-0009', 'Stored branch').buffer.toString());
  const newer = { ...original, root: 'rule-0009', version: 2, nodes: [{ id: 'rv-other', name: 'Unreadable' }] };
  await localDrafts(page, [original, newer]);
  await page.reload();
  await expect(button('Stored branch')).toBeVisible({ timeout: 7500 });
  await expect(panel).toContainText('Changes are saved in this browser');
  const update = linkFile('rule-0008', 'rule-0009', 'Updated branch');
  page.once('dialog', d => d.accept());
  await panel.locator('input[type=file]').setInputFiles(update);
  await expect(button('Updated branch')).toBeVisible();
  await page.goto('/rules?rule=rule-0009&branch=');
  await expect(panel.getByRole('alert')).toContainText('cannot read this draft');
  await expect(button('Unreadable')).toHaveCount(0);
  await expect(button('Add variant')).toBeDisabled();
  await expect(button('Import tree')).toBeDisabled();
  await expect(button('Discard draft')).toHaveCount(0);
  await expect(panel).not.toContainText('Changes are saved in this browser');
  expect(await localDrafts(page)).toEqual([JSON.parse(update.buffer.toString()), newer]);
  await page.goto('/rules?rule=rule-0008&branch=');
  await expect(button('Updated branch')).toBeVisible();
  page.once('dialog', d => d.accept());
  await button('Discard draft').click();
  await expect(button('Discard draft')).toHaveCount(0);
  expect(await localDrafts(page)).toEqual([newer]);
});

test('a different draft format saved after opening a tree cannot be overwritten', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=rule-0008&branch=');
  const panel = page.locator('.rule-variants');
  await expect(panel).toContainText('Changes are saved in this browser');
  const newer = { root: 'rule-0008', format: 'other', version: 2, saved: 'keep' };
  await localDrafts(page, [newer]);
  page.once('dialog', d => d.accept());
  await panel.locator('input[type=file]').setInputFiles(linkFile('rule-0008', 'rule-0009', 'Replacement'));
  await expect(panel.getByRole('status')).toContainText('source has changed', { timeout: 7500 });
  expect(await localDrafts(page)).toEqual([newer]);
});

test('cyclic drafts from an older session remain exportable without becoming active', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=rule-0008&branch=');
  const panel = page.locator('.rule-variants');
  const button = (name: string) => panel.getByRole('button', { name, exact: true });
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await expect(panel).toContainText('Changes are saved in this browser');
  const drafts = [
    { root: 'rule-0008', nodes: [{ id: 'rv-out', name: 'To the other tree', target: 'rule-0009' }] },
    { root: 'rule-0009', nodes: [{ id: 'rv-back', name: 'Back to the first', target: 'rule-0008' }] },
  ].map(tree => ({ ...tree, version: 1, format: 'puzzle-kit/rule-variants', base: [] }));
  await localDrafts(page, drafts);
  await page.reload();
  await expect(panel.getByRole('alert')).toContainText('cycle', { timeout: 7500 });
  await expect(button('To the other tree')).toHaveCount(0);
  await expect(button('Add variant')).toBeDisabled();
  const [file] = await Promise.all([page.waitForEvent('download'), button('Export draft').click()]);
  expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toEqual(drafts[0]);
  page.once('dialog', dialog => dialog.accept());
  await button('Discard draft').click();
  await expect(panel.getByRole('alert')).toHaveCount(0);
  await expect(button('Add variant')).toBeEnabled();
  await page.goto('/rules?rule=rule-0009&branch=');
  await expect(button('Back to the first')).toBeVisible();
  await expect(panel.getByRole('alert')).toHaveCount(0);
});

test('a local variant can be moved, reopened, exported and restored', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=rule-0008&branch=');
  const panel = page.locator('.rule-variants');
  const button = (name: string) => panel.getByRole('button', { name, exact: true });
  const heading = panel.locator('.variant-preview h3');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await expect(panel).toContainText('Changes are saved in this browser');
  await button('Add variant').click();
  await panel.locator('.variant-form select').nth(1).selectOption('folder');
  await panel.getByLabel('Variant name').fill('Test folder');
  await panel.locator('[type=submit]').click();
  await button('Add child').click();
  await panel.getByLabel('Variant name').fill('Local child');
  await panel.getByLabel('Rule text and changes (EN)').fill('A rule\nAnother condition');
  await panel.locator('[type=submit]').click();
  await expect(heading).toHaveText('Local child');
  await page.reload();
  await expect(heading).toHaveText('Local child');
  await expect(panel.locator('.variant-clauses li')).toHaveText(['A rule', 'Another condition']);
  await expect(panel.locator('.variant-label[aria-current=true]')).toContainText('Local child');
  await panel.locator('.variant-up').click();
  await expect(button('Remove')).toBeDisabled();
  await button('Local child').click();
  await button('Edit or move').click();
  await panel.locator('[name=parent]').selectOption('');
  await panel.locator('[type=submit]').click();
  await expect(heading).toHaveText('Local child');
  await expect(panel.locator('.variant-up')).toHaveCount(0);
  const download = page.waitForEvent('download');
  await button('Export tree').click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('rule-0008.variants.json');
  page.on('dialog', dialog => dialog.accept());
  await button('Discard draft').click();
  await expect(button('Local child')).toHaveCount(0);
  await panel.locator('input[type=file]').setInputFiles(await file.path());
  await expect(button('Local child')).toHaveCount(1);
  await button('Local child').click();
  await button('Remove').click();
  await expect(button('Local child')).toHaveCount(0);
  await panel.locator('.variant-head button').first().click();
  await expect(page).not.toHaveURL(/branch=/);
});

test('Tapa collection and its DB record share a tree without changing the original set', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=rule-0026&branch=rv-tapa-double');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(await page.locator('.rule-db-status').getByText(/Tapa/).count() === 0, 'Requires a Tapa pack');
  const panel = page.locator('.rule-variants');
  await expect(panel.locator('.variant-preview h3')).toHaveText('Double Tapa');
  await expect(panel.locator('.variant-head')).toContainText('140');
  const preview = panel.locator('.variant-preview');
  const choices = preview.getByRole('combobox');
  await expect(choices.locator('option')).toHaveCount(100);
  await choices.selectOption('100');
  await preview.getByRole('button', { name: 'Open in Kit', exact: true }).click();
  await expect(page.locator('.rule-workspace-bar strong')).toHaveText('Double Tapa #100');
  await expect(page.locator('#puzzle-canvas')).toBeVisible();
  await expect(page.locator('iframe.program-board')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to rules', exact: true }).click();
  await expect(choices).toHaveValue('100');
  await panel.locator('.variant-preview .btn-office-primary').click();
  await expect(page.frameLocator('iframe.program-board').locator('svg.board')).toBeVisible();
  await expect(page.locator('.rule-workspace-bar input[type=number]')).toHaveValue('100');
});
