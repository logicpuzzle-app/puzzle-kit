import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

const field = (page: Page) => page.getByRole('textbox', { name: 'Piece list', exact: true });
const tiles = (page: Page) => page.locator('[data-piece-stock] [data-piece]');
const stock = async (page: Page, names: string) => {
  await expect(tiles(page)).toHaveText([...names]);
  await expect(tiles(page).locator('rect')).toHaveCount(names.length * 5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerWidth + 1));
};

for (const [name, pieces, answer] of [
  ['pentapa', 'NTZ', [4, 5, 7, 8, 9, 10, 12, 14, 15, 16, 17, 18, 19, 21, 24]],
  ['makeroomforpentapa', 'UUU', [3, 4, 8, 10, 11, 13, 14, 15, 17, 19, 20, 21, 22, 23, 24]],
] as const) {
  test(name + ' shows each piece and checks its cover after saving and reopening', async ({ page, isMobile }) => {
    const { key, mark, verify } = await playCellBoard(page, name, 5, isMobile);
    await stock(page, pieces);
    await expect(field(page)).toHaveCount(0);
    await verify('possible');
    await verify('incorrect');
    await key('Black');
    for (const i of answer) await mark(i);
    await verify('correct');
    const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
    const buffer = await readFile(await download.path());
    const doc = JSON.parse(buffer.toString('utf8'));
    const params = doc.board.state.problem.ruleParameters;
    expect(params.list).toEqual([...pieces]);
    params.list[0] = 'P';
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    const open = (data: Buffer) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
      buffer: data, name: 'pieces.json', mimeType: 'application/json',
    });
    await open(Buffer.from(JSON.stringify(doc)));
    await expect(page.getByText(/Cannot open this board/)).toBeVisible();
    await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
    await open(buffer);
    await stock(page, pieces);
    await verify('correct');
    await key('Editor');
    await expect(page.getByRole('button', { name: 'Region borders', exact: true })).toHaveCount(name === 'pentapa' ? 0 : 1);
    await expect(field(page)).toHaveValue([...pieces].join(', '));
    await field(page).fill('X');
    await key('Apply list');
    await key('Player');
    await verify('incorrect');
    await key('Editor');
    await key('Undo');
    await stock(page, pieces);
    await key('Player');
    await verify('correct');
  });
}

test('shape buttons add to a draft, bad entries stay out of the puzzle and undo restores the list', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'pentapa', 5, isMobile);
  await key('Editor');
  await field(page).fill('P');
  await key('Apply list');
  await expect(field(page)).toHaveAttribute('aria-invalid', 'true');
  await key('Player');
  await stock(page, 'NTZ');
  await key('Editor');
  await field(page).fill('Ｉ、z');
  const details = page.locator('form[data-board-list] details');
  await details.locator('summary').click();
  await expect(details.locator('button')).toHaveCount(11);
  await expect(details.locator('rect')).toHaveCount(55);
  for (const shape of ['W', 'W', 'N']) await details.getByRole('button', { name: shape, exact: true }).click();
  await stock(page, 'IZWWN');
  await details.locator('summary').click();
  await key('Apply list');
  await expect(field(page)).toHaveValue('I, Z, W, W, N');
  await key('Undo');
  await stock(page, 'NTZ');
  await key('Redo');
  await stock(page, 'IZWWN');
});

test('resizing checks the number of pieces against five cells each', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'pentapa', 6, isMobile, 53);
  await key('Editor');
  await field(page).fill('F, F, N, T, Y, W');
  await key('Apply list');
  await key('Grid Settings');
  const size = page.getByRole('combobox', { name: 'Size', exact: true });
  await size.selectOption('5');
  await expect(size).toHaveAccessibleDescription(/6 entries.*5/);
  await expect(page.getByRole('button', { name: 'Apply', exact: true })).toBeDisabled();
  await key('Cancel');
  await key('Player');
  await stock(page, 'FFNTYW');
});

test('the solver keeps a read-only copy of the committed pieces in landscape', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'makeroomforpentapa', 8, isMobile, 61);
  await key('Editor');
  await field(page).fill('N, T');
  await page.setViewportSize({ width: 568, height: 320 });
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(field(page)).toHaveCount(0);
  await stock(page, 'ILLLNUY');
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(35);
  await expect(tiles(page).last()).toBeInViewport();
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  await expect(grid).toBeInViewport({ ratio: 0.98 });
  await key('Exit');
  await expect(field(page)).toHaveValue('I, L, L, L, N, U, Y');
});
