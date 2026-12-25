import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

const cells = (page: Page) => page.locator('[data-face] polygon[role]');
const at = (page: Page, row: number, column: number) =>
  page.getByRole('button', { name: new RegExp('^Row ' + row + ', cell ' + column + ' from the left ') });
const ink = (page: Page) => page.locator('[data-face][data-mark=ink]');
const dot = (page: Page) => page.locator('[data-face][data-mark=dot]');
const tap = (page: Page, mobile: boolean) => async (r: number, c: number) => {
  const target = at(page, r, c);
  if (mobile) await target.tap();
  else await target.click();
};

test('hexagonal cells keep a complete answer through saving, reopening and undo', async ({ page, isMobile }) => {
  const { key, verify } = await playCellBoard(page, 'hexa', 7, isMobile);
  await expect(cells(page)).toHaveCount(37);
  await expect(at(page, 1, 3)).toHaveAccessibleName(/Clue 0$/);
  await expect(at(page, 1, 3)).toHaveAttribute('aria-disabled', 'true');
  const mark = tap(page, isMobile);
  await key('White');
  await mark(1, 2);
  await expect(dot(page)).toHaveCount(1);
  await key('Black');
  for (const [r, cols] of [[2, [1, 2, 5]], [3, [1, 3, 5]], [4, [1, 4, 6]],
    [5, [1, 3, 5]], [6, [3, 4]], [7, [1, 2]]] as const) {
    for (const col of cols) await mark(r, col);
  }
  await expect(ink(page)).toHaveCount(16);
  await verify('possible');
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await file.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'hex.json', mimeType: 'application/json' });
  await verify('correct');
  await expect(cells(page)).toHaveCount(37);
  await expect(ink(page)).toHaveCount(16);
  await expect(dot(page)).toHaveCount(1);
});

test('hexagonal cells respect layer visibility and distinguish provisional answers', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'hexa', 7, isMobile);
  const mark = tap(page, isMobile);
  await key('Black');
  await mark(2, 1);
  await key('Enter Trial');
  await mark(2, 2);
  await expect(at(page, 2, 1)).toHaveAttribute('fill-opacity', '1');
  await expect(at(page, 2, 2)).toHaveAttribute('fill-opacity', '0.5');
  await key('Reject');
  await expect(ink(page)).toHaveCount(1);
  await key('Editor');
  await key('Show Answer Layer');
  await expect(ink(page)).toHaveCount(0);
  await expect(at(page, 1, 3)).toHaveAccessibleName(/Clue 0$/);
  await key('Show Problem Layer');
  await expect(page.locator('[data-face] text')).toHaveCount(0);
  await key('Show Answer Layer');
  await expect(ink(page)).toHaveCount(1);
  await key('Show Problem Layer');
  await expect(at(page, 1, 3)).toHaveAccessibleName(/Clue 0$/);
});

test('hexagonal clues can wrap around the whole cell but not pass six sides', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'hexa', 9, isMobile, 29);
  await expect(cells(page)).toHaveCount(61);
  await key('Editor');
  const label = 'Runs around six cells';
  const field = page.locator('.rule-board-tools').getByLabel(label, { exact: true });
  const surrounded = page.locator('[data-face] polygon[aria-label$="Clue 6"]');
  await surrounded.click();
  await expect(field).toHaveValue('6');
  await field.fill('2,3');
  await key('Apply clue ' + label);
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await field.fill('１，１，１');
  await key('Apply clue ' + label);
  await expect(field).toHaveValue('1,1,1');
  await expect(page.locator('[data-face][data-selected] text')).toHaveText(['1', '1·1']);
  await key('Undo');
  await expect(field).toHaveValue('6');
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(ink(page)).toHaveCount(22);
  await expect(surrounded).toBeVisible();
});

test('hexagonal tools share a drag operation and preserve the center on resize', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'hexa', 7, isMobile);
  await key('Black');
  const drag = async () => {
    const a = (await at(page, 2, 1).boundingBox())!;
    const b = (await at(page, 2, 2).boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
    await page.mouse.up();
  };
  await drag();
  await expect(ink(page)).toHaveCount(2);
  await drag();
  await expect(ink(page)).toHaveCount(0);
  await at(page, 4, 3).press('ArrowRight');
  await expect(at(page, 4, 4)).toBeFocused();
  await at(page, 4, 4).press('Enter');
  await expect(ink(page)).toHaveCount(1);
  await page.locator('[data-canvas-zoom]').getByRole('button', { name: 'Zoom In' }).click();
  await expect(page.locator('[data-canvas-zoom]')).toContainText('125%');
  await key('Actual Size (100%)');
  await key('Editor');
  await key('Grid Settings');
  const size = page.getByRole('combobox', { name: 'Size', exact: true });
  await expect(size.locator('option')).toHaveText(['4 cells per side (37 total)', '5 cells per side (61 total)']);
  await size.selectOption({ label: '5 cells per side (61 total)' });
  await key('Apply');
  await expect(cells(page)).toHaveCount(61);
  await key('Player');
  await expect(at(page, 5, 5)).toHaveAccessibleName(/Black cell$/);
  await expect(at(page, 2, 2)).toHaveAccessibleName(/Clue 2$/);
});
