import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

const alphabet = 'Letters in every row and column';
const label = 'Clockwise letter runs';

test('the same letters and judgment survive a round trip with the two clockwise clues', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'latin', 4, !!info.project.use.hasTouch);
  const tools = page.locator('.rule-board-tools');
  const button = (name: string) => tools.getByRole('button', { name, exact: true });
  const letters = page.locator('.number-layer-answer [data-wall-letter]');
  const clues = page.locator('.number-layer-problem [data-letter-run]');
  await expect(clues).toHaveText(['RDORODR', 'RDORODR']);
  await expect(button('W')).toHaveCount(0);
  await mark(6);
  await expect(button('D')).toBeDisabled();
  await mark(1);
  await button('Letter undecided').click();
  await verify('possible');
  await verify('incorrect');
  for (const [i, c] of [...'.DORDR.OO.RDROD.'].entries()) {
    if (c === '.') continue;
    if (i !== 1) await mark(i);
    if (i === 1 && !info.project.use.hasTouch) await page.keyboard.press('d');
    else await button(c).click();
  }
  await expect(letters).toHaveCount(12);
  await verify('correct');
  const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await file.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'runs.json', mimeType: 'application/json' });
  await expect(letters).toHaveCount(12);
  await expect(clues).toHaveText(['RDORODR', 'RDORODR']);
  await verify('correct');
  await key('Editor');
  await mark(6);
  const hint = tools.getByRole('textbox', { name: label });
  await expect(hint).toHaveValue('RDORODR');
  await hint.fill('RDORDOR');
  await hint.press('Enter');
  await key('Player');
  await verify('incorrect');
  await key('Editor');
  await key('Undo');
  await key('Player');
  await verify('correct');
});

test('a reduced letter set cannot drop a clue but can reopen a player letter', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'latin', 4, !!info.project.use.hasTouch);
  const tools = page.locator('.rule-board-tools');
  const count = tools.getByRole('combobox', { name: alphabet });
  const drawn = page.locator('.number-layer-answer [data-wall-letter]');
  await key('Editor');
  await expect(count.locator('option:disabled')).toHaveText(['D', 'DO']);
  await mark(6);
  const hint = tools.getByRole('textbox', { name: label });
  for (const s of ['W', 'D··O', 'D·O·R·OD']) {
    await hint.fill(s);
    await hint.press('Enter');
    await expect(hint).toHaveAttribute('aria-invalid', 'true');
  }
  await count.selectOption('4');
  await expect(hint).toHaveValue('RDORODR');
  await key('Player');
  await mark(1);
  await tools.getByRole('button', { name: 'W', exact: true }).click();
  await expect(drawn).toHaveAttribute('data-wall-letter', 'W');
  await key('Editor');
  await count.selectOption('3');
  await expect(drawn).toHaveAttribute('data-wall-letter', '?');
  await key('Undo');
  await expect(count).toHaveValue('4');
  await expect(drawn).toHaveAttribute('data-wall-letter', 'W');
  await key('Redo');
  await key('Player');
  await verify('possible');
});

test('two identical runs stay on separate lines after a clue edit', async ({ page }, info) => {
  const { key, mark } = await playCellBoard(page, 'latin', 6, !!info.project.use.hasTouch, 9);
  await key('Editor');
  await mark(11);
  const hint = page.getByRole('textbox', { name: label });
  const rows = page.locator('.number-layer-problem [aria-label="RW·RW"] [data-letter-run]');
  await expect(rows).toHaveText(['RW', 'RW']);
  expect(await rows.evaluateAll(els => els[0].getBoundingClientRect().bottom <= els[1].getBoundingClientRect().top + 1)).toBe(true);
  await expect(hint).toHaveValue('RW·RW');
  await hint.fill('ｏｒ.rw');
  await hint.press('Enter');
  await expect(hint).toHaveValue('OR·RW');
  await expect(rows).toHaveCount(0);
  await key('Undo');
  await expect(rows).toHaveText(['RW', 'RW']);
  await key('Solve');
  await expect(page.locator('.solver-layer [data-wall-letter]')).toHaveCount(24);
});

test('a full clockwise ring allows a rotated starting point and stays on one line', async ({ page }, info) => {
  const { key, mark } = await playCellBoard(page, 'latin', 6, !!info.project.use.hasTouch, 18);
  await page.setViewportSize({ width: 320, height: 568 });
  await key('Editor');
  await mark(27);
  const hint = page.getByRole('textbox', { name: label });
  await expect(hint).toHaveValue('ODRDORWR');
  await hint.fill('DRDORWRO');
  await hint.press('Enter');
  const word = page.locator('.number-layer-problem [data-letter-run="DRDORWRO"]');
  await expect(word).toHaveCount(1);
  const height = await word.evaluate(el => el.getBoundingClientRect().height);
  const cell = (await page.locator('.topology-grid-lines,.square-grid-lines').first().boundingBox())!.width / 6;
  expect(height).toBeGreaterThan(cell * 0.18);
  expect((await word.boundingBox())!.width).toBeLessThan(cell * 0.97);
  await key('Solve');
  await expect(page.locator('.solver-layer [data-wall-letter]')).toHaveCount(24);
});
