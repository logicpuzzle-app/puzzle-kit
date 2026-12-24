import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

test('a written hint stays white and editable across Kit modes, resizing and local files', async ({ page }, info) => {
  let installed = false;
  await page.route('**/rule-tapa/manifest.json', async route => { installed = true; await route.continue(); });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-mathtapa');
  const ready = () => expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await ready();
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  await click('Play example');
  const hints = page.locator('#puzzle-canvas .ring-hints');
  const label = hints.getByLabel('÷3/2', { exact: true });
  await expect(label).toBeVisible();
  const hit = async () => {
    const box = (await label.boundingBox())!;
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    if (info.project.use.hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
  const tools = page.locator('.rule-board-tools');
  await hit();
  await click('Check progress');
  await expect(tools.getByRole('status')).toHaveAttribute('data-result', 'possible');
  await click('Editor');
  await hit();
  const input = tools.getByRole('textbox', { name: 'Operator and value' });
  const apply = tools.getByRole('button', { name: 'Apply clue Operator and value' });
  await expect(input).toHaveValue('÷3/2');
  await input.fill('÷3/0');
  await apply.click();
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(tools.getByRole('alert')).toContainText('÷3/2');
  await expect(label).toBeVisible();
  const maxLength = Number(await input.getAttribute('maxlength'));
  await input.fill('3'.repeat(maxLength));
  await input.evaluate(node => (node as HTMLInputElement).setSelectionRange(0, 0));
  await tools.getByRole('button', { name: '÷', exact: true }).click();
  await expect(input).toHaveValue('3'.repeat(maxLength));
  await input.fill('3/2');
  await input.evaluate(node => (node as HTMLInputElement).setSelectionRange(0, 0));
  await tools.getByRole('button', { name: '÷', exact: true }).click();
  await expect(input).toHaveValue('÷3/2');
  // Keep the replacement in the same event turn as the operator. A
  // delayed caret adjustment must not override a subsequent selection.
  const ranges = await input.evaluate(async element => {
    const field = element as HTMLInputElement;
    const key = Array.from(field.form!.querySelectorAll('button')).find(b => b.textContent === '÷')!;
    field.focus();
    field.setSelectionRange(0, 1);
    key.click();
    await Promise.resolve();
    const inserted = [field.value, field.selectionStart, field.selectionEnd];
    field.select();
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    return [inserted, [field.value, field.selectionStart, field.selectionEnd]];
  });
  expect(ranges).toEqual([['÷3/2', 1, 1], ['÷3/2', 0, 4]]);
  await page.keyboard.insertText('*6');
  await expect(input).toHaveValue('*6');
  await apply.click();
  await expect(input).toHaveValue('×6');
  await expect(label).toHaveCount(0);
  const [download] = await Promise.all([page.waitForEvent('download'), click('Save with rules')]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await ready();
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'clues.json', mimeType: 'application/json', buffer,
  });
  await expect(page.locator('.rule-workspace-bar')).toContainText('Imported');
  await expect(hints.getByLabel('×6', { exact: true })).toHaveCount(2);
  await expect(label).toHaveCount(0);
  const dialog = page.getByRole('heading', { name: 'Grid Settings', exact: true }).locator('..');
  const sizes = dialog.getByRole('combobox', { name: 'Size', exact: true });
  await click('Grid Settings');
  await expect(sizes.getByRole('option')).toHaveText(['5 × 5', '6 × 6', '8 × 8']);
  await expect(sizes).toHaveValue('6');
  await sizes.selectOption('8');
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await click('Grid Settings');
  await expect(sizes).toHaveValue('8');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await click('Undo');
  await click('Grid Settings');
  await expect(sizes).toHaveValue('6');
});
