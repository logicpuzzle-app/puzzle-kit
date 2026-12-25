import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

test('a black cell can be left undecided before submission and survives a saved file', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'filler', 4, !!info.project.use.hasTouch);
  const pad = page.locator('.rule-board-tools').getByRole('group', { name: 'numbers' });
  const button = (name: string) => pad.getByRole('button', { name, exact: true });
  const digit = (value: string) => page.locator('.number-layer-answer [data-wall-digit="' + value + '"]');
  await mark(5);
  await expect(button('1')).toBeDisabled();
  await expect(button('White')).toBeDisabled();
  await mark(9);
  await button('White').click();
  await expect(digit('0')).toHaveCount(1);
  await verify('conflict');
  await button('Black with digit undecided').click();
  await expect(digit('0')).toHaveCount(0);
  await expect(digit('?')).toHaveCount(1);
  await verify('possible');
  await verify('incorrect');
  const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await file.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'digits.json', mimeType: 'application/json' });
  await expect(digit('?')).toHaveCount(1);
  await verify('possible');
  await mark(9);
  await button('1').click();
  await expect(digit('1')).toHaveCount(1);
  await verify('correct');
  await key('Undo');
  await expect(digit('?')).toHaveCount(1);
  await verify('incorrect');
  await mark(9);
  await button('Clear').click();
  await expect(digit('?')).toHaveCount(0);
  await verify('possible');
});

test('adjacent numbered groups are distinct and editing a clue replaces its answer in one undo step', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'filler', 4, !!info.project.use.hasTouch, 14);
  const number = (n: string) => page.locator('.rule-board-tools').getByRole('button', { name: n, exact: true });
  const labels = page.locator('.number-layer-answer [data-wall-digit]');
  for (const [slot, value] of [[10, 2], [13, 1], [14, 2]]) {
    await mark(slot);
    await number(String(value)).click();
  }
  await expect(labels).toHaveCount(3);
  await verify('correct');
  await mark(13);
  await number('2').click();
  await verify('conflict');
  await verify('incorrect');
  await key('Undo');
  await verify('correct');
  await key('Editor');
  await mark(13);
  const field = page.getByRole('textbox', { name: 'Runs of matching digits' });
  const apply = page.getByRole('button', { name: /^Apply.*Runs of matching digits/ });
  await field.fill('4,4');
  await apply.click();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await field.fill('1,7');
  await apply.click();
  await expect(page.locator('.ring-hints [aria-label="1,7"]')).toHaveCount(1);
  await key('Undo');
  await key('Player');
  await expect(labels).toHaveCount(3);
  await verify('correct');
  await key('Editor');
  await key('Solve');
  await expect(page.locator('.solver-layer [data-wall-digit="2"]')).toHaveCount(2);
  await expect(page.locator('.solver-layer [data-wall-digit="1"]')).toHaveCount(1);
});

test('a digit on a small board can exceed the number of rows and a keyboard edit respects the answer range', async ({ page }, info) => {
  const { mark, verify } = await playCellBoard(page, 'filler', 4, !!info.project.use.hasTouch);
  await mark(9);
  const pad = page.locator('.rule-board-tools');
  await pad.getByRole('button', { name: '8', exact: true }).click();
  await expect(page.locator('.number-layer-answer [data-wall-digit="8"]')).toHaveCount(1);
  await verify('conflict');
  if (!info.project.use.hasTouch) {
    await page.keyboard.press('9');
    await expect(page.locator('.number-layer-answer [data-wall-digit="8"]')).toHaveCount(1);
    await page.keyboard.press('1');
    await expect(page.locator('.number-layer-answer [data-wall-digit="1"]')).toHaveCount(1);
    await verify('correct');
  }
});
