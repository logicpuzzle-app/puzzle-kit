import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

const gray = (p: Page) => p.locator('.surface-layer-problem [fill="#d4d4d4"]');
const clues = (p: Page) => p.locator('.ring-hints > [aria-label]');
const fleet = (p: Page) => p.locator('[data-piece-stock] [data-piece]');
const field = (p: Page) => p.getByRole('textbox', { name: 'Ship lengths', exact: true });

test('empty gray sites exclude ships and black marks after saving and reopening', async ({ page, isMobile }) => {
  const { key, mark, paint, verify } = await playCellBoard(page, 'battle', 6, isMobile, 2);
  await expect(gray(page)).toHaveCount(13);
  await expect(clues(page)).toHaveCount(11);
  await expect(fleet(page)).toHaveText(['4', '4', '4', '3']);
  await expect(fleet(page).locator('rect')).toHaveCount(15);
  await key('Black');
  for (const i of [4, 10, 11]) await mark(i);
  await expect(paint).toHaveCount(1);
  await verify('conflict');
  await key('Undo');
  for (const i of [7, 8, 14, 20, 21, 22, 28, 29]) await mark(i);
  await verify('correct');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await download.path());
  const doc = JSON.parse(buffer.toString('utf8'));
  doc.board.state.problem.surfaces = {};
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const open = (data: Buffer) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: data, name: 'fleet.json', mimeType: 'application/json',
  });
  await open(Buffer.from(JSON.stringify(doc)));
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
  await open(buffer);
  await expect(gray(page)).toHaveCount(13);
  await expect(clues(page)).toHaveCount(11);
  await expect(fleet(page)).toHaveText(['4', '4', '4', '3']);
  await verify('correct');
});

test('deleting a number retains the gray cell but erasing a gray mark also frees the clue', async ({ page, isMobile }) => {
  const { key, mark, paint } = await playCellBoard(page, 'battle', 6, isMobile, 2);
  await key('Black');
  await mark(7);
  await key('Editor');
  await key('Surrounding runs');
  await mark(7);
  await page.getByRole('textbox', { name: 'Shaded runs around this cell' }).fill('1,1');
  await key('Apply clue Shaded runs around this cell');
  await expect(gray(page)).toHaveCount(14);
  await expect(clues(page)).toHaveCount(12);
  await key('Player');
  await expect(paint).toHaveCount(0);
  await key('Editor');
  await key('Undo');
  await expect(gray(page)).toHaveCount(13);
  await expect(clues(page)).toHaveCount(11);
  await key('Surrounding runs');
  await mark(1);
  await page.getByRole('button', { name: /^Delete Shaded runs/ }).click();
  await expect(gray(page)).toHaveCount(13);
  await expect(clues(page)).toHaveCount(10);
  await key('Undo');
  await key('Gray cells without ships');
  await mark(1);
  await expect(gray(page)).toHaveCount(12);
  await expect(clues(page)).toHaveCount(10);
  await key('Undo');
  await expect(gray(page)).toHaveCount(13);
  await expect(clues(page)).toHaveCount(11);
});

test('fleet input counts each ship, validates lengths and checks the sum before resizing', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'battle', 10, isMobile, 59);
  await key('Editor');
  const tools = page.locator('.rule-board-tools');
  await expect(tools).toContainText('Adding a clue turns its cell gray.');
  await expect(tools).not.toContainText('ruleDb.');
  await expect(fleet(page)).toHaveCount(11);
  await field(page).fill('4, 5');
  await key('Apply list');
  await expect(field(page)).toHaveAttribute('aria-invalid', 'true');
  await field(page).fill('１、３、４');
  const details = page.locator('form[data-board-list] details');
  await details.locator('summary').click();
  await expect(details.locator('button')).toHaveCount(4);
  await details.getByRole('button', { name: '4', exact: true }).click();
  await details.locator('summary').click();
  await key('Apply list');
  await expect(fleet(page)).toHaveText(['1', '3', '4', '4']);
  await expect(fleet(page).locator('rect')).toHaveCount(12);
  await field(page).fill(Array(10).fill('4').join(','));
  await key('Apply list');
  await key('Grid Settings');
  const size = page.getByRole('combobox', { name: 'Size', exact: true });
  await size.selectOption('6');
  await expect(size).toHaveAccessibleDescription(/40 cells.*36/);
  await expect(page.getByRole('button', { name: 'Apply', exact: true })).toBeDisabled();
  await key('Cancel');
  await key('Undo');
  await expect(fleet(page)).toHaveText(['1', '3', '4', '4']);
  await key('Undo');
  await expect(fleet(page)).toHaveCount(11);
});
