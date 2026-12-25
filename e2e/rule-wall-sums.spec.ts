import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

test('lowering the line limit keeps the wall and undo restores all affected digits', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'hungarian', 4, !!info.project.use.hasTouch);
  const tools = page.locator('.rule-board-tools');
  const button = (name: string) => tools.getByRole('button', { name, exact: true });
  const count = tools.getByRole('combobox', { name: 'Highest digit in each line' });
  const digits = (n: string) => page.locator('.number-layer-answer [data-wall-digit="' + n + '"]');
  await expect(tools).toContainText('Use 1–3 once in each row and column');
  await expect(button('4')).toHaveCount(0);
  await mark(0);
  await expect(button('1')).toBeDisabled();
  const answer = '0132120330212310';
  for (const [slot, digit] of [...answer].entries()) if (digit !== '0') {
    await mark(slot);
    await button(digit).click();
  }
  await expect(digits('3')).toHaveCount(4);
  await verify('correct');
  await key('Editor');
  await expect(count).toHaveValue('3');
  await expect(tools).toContainText('Lowering the limit');
  await count.selectOption('2');
  await key('Player');
  await expect(button('3')).toHaveCount(0);
  await expect(digits('3')).toHaveCount(0);
  await expect(digits('?')).toHaveCount(4);
  await expect(digits('2')).toHaveCount(4);
  await verify('incorrect');
  await key('Editor');
  await key('Undo');
  await expect(count).toHaveValue('3');
  await key('Player');
  await expect(digits('3')).toHaveCount(4);
  await verify('correct');
  await key('Editor');
  await count.selectOption('4');
  await key('Player');
  await expect(button('4')).toHaveCount(1);
  await mark(2);
  await button('4').click();
  await expect(digits('4')).toHaveCount(1);
  await verify('conflict');
  const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await file.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'digits.json', mimeType: 'application/json' });
  await expect(tools).toContainText('Use 1–4 once in each row and column');
  await expect(digits('4')).toHaveCount(1);
  await verify('conflict');
});

test('a single sum of twenty-two is different from two separate runs of two', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'hungarian', 6, !!info.project.use.hasTouch, 37);
  await verify('possible');
  await key('Editor');
  await mark(10);
  const field = page.getByRole('textbox', { name: 'Digit sums per run' });
  const apply = page.getByRole('button', { name: /^Apply.*Digit sums per run/ });
  await expect(field).toHaveValue('22');
  await field.fill('41');
  await apply.click();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await field.fill('2,2');
  await apply.click();
  const labels = (s: string) => page.locator('.ring-hints [aria-label="' + s + '"]');
  await expect(labels('2,2')).toHaveCount(1);
  await expect(labels('22')).toHaveCount(1);
  await key('Undo');
  await expect(labels('2,2')).toHaveCount(0);
  await expect(labels('22')).toHaveCount(2);
  await key('Solve');
  await expect(page.locator('.solver-layer [data-wall-digit="4"]')).toHaveCount(6);
});

test('an upper bound applies to keyboard input even when the board is large', async ({ page }, info) => {
  const { mark, verify } = await playCellBoard(page, 'hungarian', 7, !!info.project.use.hasTouch, 13);
  await expect(page.locator('.ring-hints [aria-label="2,2,7"]')).toHaveCount(1);
  await mark(3);
  const pad = page.locator('.rule-board-tools');
  await pad.getByRole('button', { name: '4', exact: true }).click();
  await expect(pad.getByRole('button', { name: '5', exact: true })).toHaveCount(0);
  if (!info.project.use.hasTouch) await page.keyboard.press('5');
  await expect(page.locator('.number-layer-answer [data-wall-digit="4"]')).toHaveCount(1);
  await verify('possible');
});
