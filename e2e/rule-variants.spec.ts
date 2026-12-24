import { readFile } from 'node:fs/promises';
import { test, expect } from './fixtures';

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
  // Seed this test's isolated browser context with the old on-disk format.
  await page.evaluate(async files => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('puzzle-kit-rule-variants', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('drafts', 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        for (const file of files) tx.objectStore('drafts').put(file);
      });
    } finally { db.close(); }
  }, drafts);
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
