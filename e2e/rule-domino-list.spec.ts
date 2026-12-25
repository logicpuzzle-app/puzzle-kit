import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

test('a list change affects the same answer, undo restores it and a file keeps duplicates', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'tapamino', 4, !!info.project.use.hasTouch);
  const tools = page.locator('.rule-board-tools');
  const button = (name: string) => tools.getByRole('button', { name, exact: true });
  const list = tools.getByRole('textbox', { name: 'Domino list' });
  await expect(tools).toContainText('Dominoes to use · 1–3, 2–3, 3–3');
  await expect(button('4')).toHaveCount(0);
  await mark(1);
  await expect(button('2')).toBeDisabled();
  const answer = '0000002300030133';
  for (const [slot, digit] of [...answer].entries()) if (digit !== '0') {
    await mark(slot);
    await button(digit).click();
  }
  await verify('correct');
  await key('Editor');
  await expect(list).toHaveValue('1–3, 2–3, 3–3');
  await list.fill('1-2,4-3');
  await button('Apply list').click();
  await expect(list).toHaveAttribute('aria-invalid', 'true');
  await expect(tools.getByRole('alert')).toContainText('Use pairs');
  await list.fill('１－２、1–2、2–3');
  await list.press('Enter');
  await expect(list).toHaveValue('1–2, 1–2, 2–3');
  await key('Player');
  await verify('incorrect');
  await key('Editor');
  await key('Undo');
  await expect(list).toHaveValue('1–3, 2–3, 3–3');
  await key('Player');
  await verify('correct');
  await key('Editor');
  await list.fill('1-1,1-1,2-3');
  await button('Apply list').click();
  await key('Player');
  const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await file.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'dominoes.json', mimeType: 'application/json' });
  await expect(tools).toContainText('Dominoes to use · 1–1, 1–1, 2–3');
  await expect(page.locator('.number-layer-answer [data-wall-digit]')).toHaveCount(6);
  await verify('incorrect');
});

test('a two-digit sum has one run and the dominoes are visible in the solved values', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'tapamino', 4, !!info.project.use.hasTouch);
  await verify('possible');
  await key('Editor');
  await mark(10);
  const field = page.getByRole('textbox', { name: 'Domino sums per run' });
  const apply = page.getByRole('button', { name: /^Apply.*Domino sums per run/ });
  await expect(field).toHaveValue('15');
  await field.fill('25');
  await apply.click();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await field.fill('1,5');
  await apply.click();
  const labels = (s: string) => page.locator('.ring-hints [aria-label="' + s + '"]');
  await expect(labels('1,5')).toHaveCount(1);
  await expect(labels('15')).toHaveCount(0);
  await key('Undo');
  await expect(labels('1,5')).toHaveCount(0);
  await expect(labels('15')).toHaveCount(1);
  await key('Solve');
  await expect(page.locator('.solver-layer [data-wall-digit="3"]')).toHaveCount(4);
  await expect(page.locator('.solver-layer [data-wall-digit]')).toHaveCount(6);
});

test('a small landscape screen exposes the list, the bounded pad and the grid together', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'tapamino', 5, !!info.project.use.hasTouch, 19);
  await page.setViewportSize({ width: 568, height: 320 });
  const tools = page.locator('.rule-board-tools');
  await page.locator('.manual-review summary').click();
  await key('Editor');
  const field = tools.getByRole('textbox', { name: 'Domino list' });
  await expect(field).toHaveValue('1–1, 1–2, 1–3, 2–3, 3–3');
  await field.fill('1-1, 1-2, 1-3, 2-3, 3-3');
  await tools.getByRole('button', { name: 'Apply list' }).click();
  await expect(field).toHaveValue('1–1, 1–2, 1–3, 2–3, 3–3');
  await expect.poll(() => tools.evaluate(p => p.scrollWidth - p.clientWidth)).toBeLessThan(2);
  await key('Player');
  await mark(3);
  await tools.getByRole('button', { name: '1', exact: true }).click();
  if (!info.project.use.hasTouch) await page.keyboard.press('4');
  await expect(page.locator('.number-layer-answer [data-wall-digit="1"]')).toHaveCount(1);
  await page.setViewportSize({ width: 320, height: 568 });
  await verify('possible');
  await expect(tools.locator('[data-result]')).toBeInViewport();
  await expect.poll(() => tools.evaluate(p => p.scrollWidth - p.clientWidth)).toBeLessThan(2);
});
