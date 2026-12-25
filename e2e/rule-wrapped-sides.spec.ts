import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

async function prepared(page: Page, wrap: boolean, h: number, w: number, clues: (number | number[])[][] = []) {
  const puzzle = { topo: wrap ? 'torus' : 'square', size: h, h, w, m: 'shade', params: [], items: [], clues };
  const name = wrap ? 'toroidal' : 'tapa';
  await page.route('**/rule-tapa/data/' + name + '.json', route => route.fulfill({ json: Array(100).fill(puzzle) }));
  return name;
}

test('an edge clue reads across the seam after editing, undo and reopening in the player', async ({ page, isMobile }) => {
  const { mark, key, verify, paint } = await playCellBoard(page, 'toroidal', 6, isMobile);
  const arrows = page.locator('[data-wrap-side]');
  await expect(arrows).toHaveCount(24);
  await expect(page.locator('.rule-board-tools')).toContainText('The top joins the bottom');
  await verify('possible');
  await key('Black');
  await mark(1);
  await expect(paint).toHaveCount(0);
  for (const i of [0, 3, 5, 9, 10, 11, 16, 18, 20, 21, 22, 23, 29, 30, 31]) await mark(i);
  await verify('correct');
  await key('Editor');
  await mark(1);
  const entry = page.getByRole('textbox', { name: 'Shaded runs around this cell' });
  await expect(entry).toHaveValue('3');
  await entry.fill('1');
  await key('Apply clue Shaded runs around this cell');
  await key('Player');
  await verify('incorrect');
  await verify('conflict');
  await key('Editor');
  await key('Undo');
  await key('Player');
  await verify('correct');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'edges.json', mimeType: 'application/json' });
  await expect(arrows).toHaveCount(24);
  await expect(paint).toHaveCount(15);
  await verify('correct');
});

test('a clue and its diagonal neighbor can occupy opposite corners of a rectangle', async ({ page, isMobile }) => {
  const clues = Array.from({ length: 11 }, (_, i) => [i, [i % 4 === 1 ? 0 : 1]]);
  const name = await prepared(page, true, 3, 4, clues);
  const { key, verify } = await playCellBoard(page, name, 4, isMobile);
  for (const side of ['top', 'right', 'bottom', 'left'])
    await expect(page.locator('[data-wrap-side="' + side + '"]')).toHaveCount(side === 'top' || side === 'bottom' ? 4 : 3);
  await verify('possible');
  await key('Black');
  const box = (await page.locator('.topology-grid-lines,.square-grid-lines').first().boundingBox())!;
  const x = box.x + box.width * 7 / 8, y = box.y + box.height * 5 / 6;
  if (isMobile) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await verify('correct');
  await key('Editor');
  await key('Grid Settings');
  const dialog = page.getByRole('heading', { name: 'Grid Settings', exact: true }).locator('..');
  const rows = dialog.getByRole('spinbutton', { name: 'Rows' });
  const cols = dialog.getByRole('spinbutton', { name: 'Columns' });
  const apply = dialog.getByRole('button', { name: 'Apply', exact: true });
  for (const field of [rows, cols]) {
    await expect(field).toHaveAttribute('min', '3');
    await field.fill('2');
    await expect(apply).toBeDisabled();
    await expect(field).toHaveAccessibleDescription(/whole numbers from 3 to 50/);
    await field.fill('4');
  }
  await cols.fill('5');
  await apply.click();
  await expect(page.locator('[data-wrap-side]')).toHaveCount(18);
});

for (const wrap of [true, false]) test('connection and a 2×2 block over an edge with wrapping ' + wrap, async ({ page, isMobile }) => {
  const name = await prepared(page, wrap, 4, 4);
  const { key, mark, verify } = await playCellBoard(page, name, 4, isMobile);
  await expect(page.locator('[data-wrap-side]')).toHaveCount(wrap ? 16 : 0);
  await key('Black');
  await mark(0);
  await mark(3);
  await verify(wrap ? 'correct' : 'incorrect');
  for (const i of [4, 7, 8, 9, 10, 11]) await mark(i);
  await verify(wrap ? 'incorrect' : 'correct');
  await verify(wrap ? 'conflict' : 'possible');
});
