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
