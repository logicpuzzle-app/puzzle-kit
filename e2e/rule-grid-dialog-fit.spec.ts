import { expect, requireRulePack, test } from './fixtures';

requireRulePack('engine', 'Requires the optional catalogue');

test('grid settings fit on short and narrow screens and preserve cancel and apply', async ({ page }) => {
  let installed = false;
  await page.route('**/rule-engine/manifest.json', async route => { installed = true; await route.continue(); });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=rule-0021');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional catalogue');
  await page.locator('.rule-builtin').getByRole('button', { name: 'Edit', exact: true }).click();
  const open = () => page.getByRole('button', { name: 'Grid Settings', exact: true }).first().click();
  const dialog = page.getByRole('heading', { name: 'Grid Settings', exact: true }).locator('..');
  const size = dialog.getByRole('spinbutton').nth(2);
  const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true });
  for (const [width, height] of [[320, 640], [390, 855], [568, 320]]) {
    await page.setViewportSize({ width, height });
    await open();
    await expect(dialog).toBeVisible();
    const fits = await dialog.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      const items = [...el.querySelectorAll('h2, input, button')];
      return bounds.left >= 0 && bounds.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
        items.every(item => {
          const box = item.getBoundingClientRect();
          return box.left >= bounds.left && box.right <= bounds.right;
        });
    });
    expect(fits).toBe(true);
    const original = await size.inputValue();
    const next = original === '42' ? '40' : '42';
    await size.fill(next);
    await cancel.click();
    await open();
    await expect(size).toHaveValue(original);
    await size.fill(next);
    await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
    await open();
    await expect(size).toHaveValue(next);
    await cancel.click();
  }
});
