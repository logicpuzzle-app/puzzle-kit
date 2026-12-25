import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

const clue = (page: Page, value: string) => page.locator('.ring-hints > g[aria-label="' + value + '"]');
const entry = (page: Page) => page.getByRole('textbox', { name: 'Shaded runs around this cell' });
const choose = (page: Page) => page.getByRole('button', { name: 'Apply clue Shaded runs around this cell' }).click();

test('the middle row occurs once and edits above the axis change the supplied diagram too', async ({ page, isMobile }) => {
  const { key, mark, paint, verify } = await playCellBoard(page, 'mirror', 5, isMobile);
  await expect(page.locator('[data-fold-axis="row"]')).toHaveCount(1);
  await expect(clue(page, '7')).toHaveCount(1);
  await expect(clue(page, '2')).toHaveCount(2);
  await key('Black');
  for (const i of [0, 20, 11]) await mark(i);
  await expect(paint).toHaveCount(0);
  for (const i of [1, 5, 6, 7, 12, 15, 16, 17]) await mark(i);
  await verify('incorrect');
  await verify('possible');
  await mark(21);
  await verify('correct');
  await key('Editor');
  await mark(8);
  await expect(entry(page)).toHaveValue('2');
  await entry(page).fill('1,1');
  await choose(page);
  await expect(clue(page, '1,1')).toHaveCount(2);
  await mark(18);
  await expect(entry(page)).toHaveValue('1,1');
  await key('Player');
  await verify('conflict');
  await key('Editor');
  await key('Undo');
  await expect(clue(page, '2')).toHaveCount(2);
  await key('Player');
  await verify('correct');
});

test('an even board rejects a partial pair on import and preserves both clue sites after reopening', async ({ page, isMobile }) => {
  const { key, mark, verify } = await playCellBoard(page, 'mirror', 6, isMobile, 20);
  await expect(page.locator('[data-fold-axis="between"]')).toHaveCount(1);
  await key('Black');
  for (const i of [0, 3, 4, 5, 6, 7, 8, 9, 12, 15, 18, 21, 24, 25, 26, 27, 30, 33, 34, 35]) await mark(i);
  await verify('correct');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await download.path());
  const doc = JSON.parse(buffer.toString('utf8'));
  const numbers = doc.board.state.problem.numbers;
  expect(Object.keys(numbers)).toHaveLength(8);
  delete numbers[Object.keys(numbers)[0]];
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const open = (data: Buffer) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: data, name: 'diagram.json', mimeType: 'application/json',
  });
  await open(Buffer.from(JSON.stringify(doc)));
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
  await open(buffer);
  await expect(clue(page, '4')).toHaveCount(2);
  await verify('correct');
  await key('Editor');
  await mark(31);
  await entry(page).fill('');
  await choose(page);
  await expect(clue(page, '4')).toHaveCount(0);
  await key('Undo');
  await expect(clue(page, '4')).toHaveCount(2);
});

test('a new pair clears the two hidden answer cells together and undo restores them', async ({ page, isMobile }) => {
  const { key, mark, paint } = await playCellBoard(page, 'mirror', 5, isMobile);
  await key('Black');
  for (const i of [1, 21]) await mark(i);
  await expect(paint).toHaveCount(2);
  await key('Editor');
  await mark(1);
  await entry(page).fill('0');
  await choose(page);
  await expect(clue(page, '0')).toHaveCount(2);
  await key('Player');
  await expect(paint).toHaveCount(0);
  await key('Editor');
  await key('Undo');
  await key('Player');
  await expect(paint).toHaveCount(2);
});

test('resizing across odd and even board heights moves the axis and creates one new counterpart', async ({ page, isMobile }) => {
  const { key, verify } = await playCellBoard(page, 'mirror', 5, isMobile);
  await key('Editor');
  for (const side of [6, 7, 5]) {
    await key('Grid Settings');
    const dialog = page.getByRole('heading', { name: 'Grid Settings', exact: true }).locator('..');
    const sizes = dialog.getByRole('combobox', { name: 'Size' });
    await expect(sizes.locator('option')).toHaveCount(3);
    await sizes.selectOption(String(side));
    await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(page.locator('[data-fold-axis]')).toHaveAttribute('data-fold-axis', side % 2 ? 'row' : 'between');
    await expect(clue(page, '7')).toHaveCount(side % 2 ? 1 : 2);
    await expect(clue(page, '2')).toHaveCount(2);
    await expect(clue(page, '3')).toHaveCount(2);
  }
  await key('Player');
  await verify('possible');
});
