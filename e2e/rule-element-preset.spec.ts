import { test, expect } from './fixtures';
import { readFileSync } from 'node:fs';

const file = readFileSync(new URL('./fixtures/renamed-loop.json', import.meta.url));

test('a renamed set links the supplied text and opens its example without packs', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.route('**/rule-{engine,tapa}/manifest.json', route => route.fulfill({ status: 404 }));
  await page.goto('/rules');
  const catalog = page.locator('.rule-catalog');
  await expect(catalog).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'renamed-loop.json', mimeType: 'application/json', buffer: file,
  });
  await expect(page.locator('.rule-db-status strong')).toHaveText('renamed-loop.json');
  await expect(catalog).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('#rule-heading')).toHaveText('Loop through cells (alias)');
  await expect(page.locator('.rule-heading-row .rule-buttons')).toHaveCount(0);
  await expect(page.locator('.rule-meta')).toContainText('Puzzle Kit / simpleloop');
  const lines = page.locator('[data-source=engine] .rule-lines button');
  await lines.last().click();
  await expect(page.locator('[data-constraint="simpleloop.empty-cells"] button')).toHaveClass(/is-linked/);
  await page.locator('[data-constraint="simpleloop.no-empty-cell"] button').click();
  await expect(lines.first()).toHaveClass(/is-linked/);
  await expect(lines.last()).not.toHaveClass(/is-linked/);
  await page.getByRole('button', { name: 'Play example', exact: true }).click();
  await expect(page.locator('#puzzle-canvas')).toBeVisible();
  await expect(page.locator('.manual-review')).toHaveCount(0);
});
