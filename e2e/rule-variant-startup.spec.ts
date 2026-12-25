import { expect, requireRulePack, test } from './fixtures';

requireRulePack('engine');

test('the variant editor waits for the initial catalog and keeps edits on a failed import', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  let requested = false;
  await page.route('**/rule-engine/manifest.json', async route => {
    requested = true;
    await hold;
    await route.fallback();
  });

  const catalog = page.locator('.rule-catalog');
  const panel = page.locator('.rule-variants');
  try {
    await page.goto('/rules?rule=rule-0008&branch=');
    await expect.poll(async () => requested || await catalog.getAttribute('aria-busy') === 'false').toBeTruthy();
    test.skip(!requested && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
    await expect(catalog).toHaveAttribute('aria-busy', 'true');
    await expect(panel).toHaveCount(0);
  } finally {
    release();
  }

  await expect(catalog).toHaveAttribute('aria-busy', 'false');
  await expect(panel).toContainText('Changes are saved in this browser');
  await panel.getByRole('button', { name: 'Add variant' }).click();
  const field = panel.getByLabel('Variant name');
  await field.fill('Pending edit');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{'),
  });
  await expect(page.locator('.rule-db-error')).toBeVisible();
  await expect(field).toHaveValue('Pending edit');
  await panel.locator('[type=submit]').click();
  await expect(panel.locator('.variant-preview h3')).toHaveText('Pending edit');
  await page.reload();
  await expect(panel.locator('.variant-preview h3')).toHaveText('Pending edit');
});
