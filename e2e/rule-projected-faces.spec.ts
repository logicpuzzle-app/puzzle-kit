import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

const board = (page: Page) => page.locator('[data-face-board]');
const ink = (page: Page) => board(page).locator('[data-mark=ink]');
const faces = (page: Page) => board(page).locator('polygon[role]');

async function point(page: Page, mobile: boolean, extent: number, x: number, y: number) {
  const box = (await board(page).boundingBox())!;
  const pos: [number, number] = [box.x + x * box.width / extent, box.y + y * box.height / extent];
  if (mobile) await page.touchscreen.tap(...pos);
  else await page.mouse.click(...pos);
}

async function reopen(page: Page, key: (name: string) => Promise<void>) {
  const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await file.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'projection.json', mimeType: 'application/json' });
}

test('cube faces meeting at the middle corner can be painted independently and reopened', async ({ page, isMobile }) => {
  const { key, verify } = await playCellBoard(page, 'cubic', 6, isMobile);
  await expect(faces(page)).toHaveCount(27);
  await key('Black');
  for (const [x, y] of [[3, 2.5], [2.5, 3.25], [3.5, 3.25]]) await point(page, isMobile, 6, x, y);
  await expect(ink(page)).toHaveCount(3);
  await verify('incorrect');
  await key('Undo');
  await expect(ink(page)).toHaveCount(2);
  await reopen(page, key);
  await expect(ink(page)).toHaveCount(2);
  await key('Editor');
  await key('Solve');
  await expect(ink(page)).toHaveCount(11);
  await expect(board(page).locator('text')).toHaveCount(7);
});

test('a two-digit clue remains a single run when clicked on either side of a merged square', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'quad', 5, isMobile, 9);
  await expect(faces(page)).toHaveCount(22);
  await key('Editor');
  const label = 'Shaded runs around the outline';
  const field = page.locator('.rule-board-tools').getByLabel(label, { exact: true });
  await point(page, isMobile, 5, 2.5, 1.5);
  await expect(field).toHaveValue('10');
  await field.fill('１、１');
  await key('Apply clue ' + label);
  await point(page, isMobile, 5, 3.5, 2.5);
  await expect(field).toHaveValue('1,1');
  await field.fill('10,1');
  await key('Apply clue ' + label);
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await key('Undo');
  await expect(field).toHaveValue('10');
  await key('Solve');
  await expect(ink(page)).toHaveCount(12);
  await expect(board(page).locator('text').filter({ hasText: /^10$/ })).toHaveCount(1);
});

test('the near and far parts of a perspective board stay independently reachable', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'perspective', 15, isMobile);
  await expect(faces(page)).toHaveCount(45);
  await key('Black');
  await point(page, isMobile, 15, 5.5, 5.5);
  await point(page, isMobile, 15, 3, 1);
  await expect(ink(page)).toHaveCount(2);
  await key('Zoom In');
  await expect(page.locator('[data-canvas-zoom]')).toContainText('125%');
  await key('Actual Size (100%)');
  await reopen(page, key);
  await expect(ink(page)).toHaveCount(2);
  await key('Editor');
  await key('Solve');
  await expect(ink(page)).toHaveCount(19);
});

test('connections between four boards do not intercept neighboring cells and survive a reload', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'taparch', 6, isMobile);
  await expect(faces(page)).toHaveCount(36);
  const links = board(page).locator('[data-face-link]');
  await expect(links).toHaveCount(8);
  await expect(links.first()).toHaveAccessibleName(/^Connection from Row/);
  await key('Black');
  await point(page, isMobile, 22, 13, 1);
  await point(page, isMobile, 22, 21, 9);
  await point(page, isMobile, 22, 21, 1);
  await expect(ink(page)).toHaveCount(2);
  await reopen(page, key);
  await expect(links).toHaveCount(8);
  await expect(ink(page)).toHaveCount(2);
  await key('Editor');
  await key('Solve');
  await expect(ink(page)).toHaveCount(16);
  await expect(links).toHaveCount(8);
});
