import { test, expect } from './fixtures';
import { readFileSync } from 'node:fs';

const file = readFileSync(new URL('./fixtures/unknown-relation.json', import.meta.url));

test('a familiar name and tools cannot choose a different validation rule', async ({ page, isMobile }) => {
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=rule-0012');
  const catalog = page.locator('.rule-catalog');
  await expect(catalog).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'unknown-relation.json', mimeType: 'application/json', buffer: file,
  });
  await expect(page.locator('.rule-db-status strong')).toHaveText('unknown-relation.json');
  await expect(catalog).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('[data-source=program]')).toContainText('demo::Unknown');
  await expect(page.locator('[data-source=kit]')).toHaveCount(0);
  const targets = page.locator('[data-source=bindings]');
  await expect(targets).toContainText('File definition');
  await expect(targets).toContainText('Not registered');
  await expect(targets).not.toContainText('kgen');
  await expect(page.getByRole('button', { name: 'Play example', exact: true })).toHaveCount(0);
  await expect(page.locator('.rule-builtin')).toContainText('Manual review');
  await page.getByRole('button', { name: 'Open drawing board', exact: true }).click();
  await expect(page.locator('#puzzle-canvas')).toBeVisible();
  await page.locator('.manual-review summary').click();
  const checkbox = page.getByLabel('Shade two cells in each outlined region.');
  await expect(checkbox).toBeVisible();
  const center = await checkbox.evaluate(input => {
    const rect = input.getBoundingClientRect();
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
    return { x, y, hit: document.elementFromPoint(x, y) === input };
  });
  expect(center.hit).toBe(true);
  if (isMobile) await page.touchscreen.tap(center.x, center.y);
  else await page.mouse.click(center.x, center.y);
  await expect(checkbox).toBeChecked();
  await expect(page.locator('.manual-review summary')).toContainText('1 / 1');
  await checkbox.press('Space');
  await expect(page.locator('.manual-review summary')).toContainText('0 / 1');
});
