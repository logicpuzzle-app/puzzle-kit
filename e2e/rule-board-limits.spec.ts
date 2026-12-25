import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

test('the rule workspace checks total area and accepts a long rectangular board', async ({ page }) => {
  let installed = false;
  await page.route('**/rule-tapa/manifest.json', async route => { installed = true; await route.fallback(); });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-tapa');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  await page.locator('.rule-builtin').getByRole('button', { name: 'Edit', exact: true }).click();
  const open = () => page.getByRole('button', { name: 'Grid Settings', exact: true }).first().click();
  const dialog = page.getByRole('heading', { name: 'Grid Settings', exact: true }).locator('..');
  const rows = dialog.getByRole('spinbutton', { name: 'Rows' });
  const cols = dialog.getByRole('spinbutton', { name: 'Columns' });
  const apply = dialog.getByRole('button', { name: 'Apply', exact: true });
  await open();
  await expect(dialog.getByRole('button', { name: 'Hexagon' })).toHaveCount(0);
  for (const bad of ['', '0', '2.5', '51']) {
    await rows.fill(bad);
    await expect(apply).toBeDisabled();
    await expect(rows).toHaveAccessibleDescription(/whole numbers from 1 to 50/);
  }
  await rows.fill('50');
  await cols.fill('33');
  await expect(apply).toBeDisabled();
  await expect(cols).toHaveAccessibleDescription(/1,650 cells.*1,600/);
  await cols.press('Enter');
  await expect(dialog).toBeVisible();
  await cols.fill('32');
  await expect(apply).toBeEnabled();
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await apply.click();
  await open();
  await expect(rows).toHaveValue('50');
  await expect(cols).toHaveValue('32');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Undo', exact: true }).first().click();
  await open();
  await expect(rows).toHaveValue('8');
  await expect(cols).toHaveValue('8');
});
