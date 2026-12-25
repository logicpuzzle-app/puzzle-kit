import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

for (const id of ['word', 'scrabble', 'tapamino', 'full']) {
  test(id + ' explains a rejected list before closing the grid dialog and preserves all entries', async ({ page }) => {
    let installed = false;
    page.on('response', response => {
      if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true;
    });
    await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
    await page.goto('/rules/?rule=tapa-' + id);
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
    await page.locator('.rule-builtin').getByRole('button', { name: 'Edit', exact: true }).click();
    const open = () => page.getByRole('button', { name: 'Grid Settings', exact: true }).first().click();
    const dialog = page.getByRole('heading', { name: 'Grid Settings', exact: true }).locator('..');
    const size = dialog.getByRole('combobox', { name: 'Size' });
    const apply = dialog.getByRole('button', { name: 'Apply', exact: true });
    await open();
    await size.selectOption('5');
    await apply.click();
    const domino = id === 'tapamino', tooMany = domino || id === 'full';
    const field = page.getByRole('textbox', { name: domino ? 'Domino list' : 'Word list', exact: true });
    const entry = domino ? '1–2' : 'UP';
    const big = tooMany ? Array(17).fill(entry).join(', ') : 'UP, INTERDISCIPLINARY';
    const short = tooMany ? Array(16).fill(entry).join(', ') : 'UP, ABCDEFGHIJKLMNOP';
    const submit = page.getByRole('button', { name: 'Apply list', exact: true });
    await field.fill(big);
    await submit.click();
    await open();
    await size.selectOption('4');
    await expect(apply).toBeDisabled();
    await expect(size).toHaveAttribute('aria-invalid', 'true');
    await expect(size).toHaveAccessibleDescription(tooMany ? /17 entries.*16/ : /Word 2 has 17 letters.*16/);
    await size.press('Enter');
    await expect(dialog).toBeVisible();
    await size.selectOption('5');
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await expect(apply).toBeEnabled();
    await size.press('Escape');
    await expect(field).toHaveValue(big);
    await field.fill(short);
    await submit.click();
    await open();
    await size.selectOption('4');
    await expect(apply).toBeEnabled();
    await apply.click();
    await expect(field).toHaveValue(short);
    await open();
    await expect(size).toHaveValue('4');
  });
}
