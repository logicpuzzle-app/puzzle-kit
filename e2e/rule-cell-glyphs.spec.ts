import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

const glyph = (page: Page, value: string) => page.locator('.symbol-layer-problem [data-cell-glyph="' + value + '"]');
const clues = (page: Page) => page.locator('.ring-hints > [aria-label]');

test('chess pieces are white cells, with separate controls from letters or ordinary numbers', async ({ page }, info) => {
  const touch = !!info.project.use.hasTouch;
  if (touch) await page.setViewportSize({ width: 320, height: 680 });
  const { mark, key, verify, paint } = await playCellBoard(page, 'chess', 6, touch);
  await expect(glyph(page, '♖')).toHaveCount(1);
  await key('Black');
  for (const slot of [1, 2, 3, 15, 23]) await mark(slot);
  await expect(paint).toHaveCount(0);
  await mark(6);
  await expect(paint).toHaveCount(1);
  await key('Editor');
  await key('Chess piece');
  const pieces = page.getByRole('combobox', { name: 'Choose a piece' });
  await pieces.selectOption('♛');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await mark(3);
  await expect(glyph(page, '♛')).toHaveCount(1);
  await expect(glyph(page, '♖')).toHaveCount(0);
  await key('Undo');
  await expect(glyph(page, '♖')).toHaveCount(1);
  await mark(2);
  await expect(clues(page)).toHaveCount(5);
  await key('Undo');
  await expect(clues(page)).toHaveCount(6);
  await mark(6);
  await expect(paint).toHaveCount(0);
  await key('Undo');
  await key('Player');
  await expect(paint).toHaveCount(1);
  await verify('possible');
});

for (const [example, first, other] of [['alternative', 24, 8], ['sweeper', 2, 3]] as const) {
  test(example + ' keeps letters legible on black cells and detects two inconsistent marks', async ({ page }, info) => {
    const { mark, key, paint, verify } = await playCellBoard(page, example, 6, !!info.project.use.hasTouch);
    const letters = glyph(page, 'A');
    await key('Black');
    await mark(first);
    await expect(paint).toHaveCount(1);
    await expect(letters.locator('xpath=self::*[@fill="#ffffff"]')).toHaveCount(1);
    await verify('possible');
    if (example === 'sweeper') {
      await key('Undo');
      await key('White');
      await mark(first);
    }
    await mark(other);
    await verify('conflict');
    await key('Undo');
    await key('Undo');
    await key('Editor');
    await key('Letter');
    const list = page.getByRole('combobox', { name: 'Choose a letter' });
    await list.selectOption('Z');
    await mark(first);
    await expect(glyph(page, 'Z')).toHaveCount(1);
    await mark(first);
    await expect(glyph(page, 'Z')).toHaveCount(0);
    await key('Undo');
    await expect(glyph(page, 'Z')).toHaveCount(1);
    await key('Undo');
    await key('Player');
    await verify('possible');
  });
}

test('letter endpoints accept paths, remain above solver lines and reopen with a solved board', async ({ page }, info) => {
  const { mark, key, verify, lines, paint } = await playCellBoard(page, 'connection', 5, !!info.project.use.hasTouch);
  await key('Black');
  for (const slot of [2, 7, 8, 10, 11, 12, 15, 17, 18, 19, 20, 24]) await mark(slot);
  await key('Cell lines');
  for (const [a, b] of [[2, 7], [7, 8], [10, 11], [10, 15], [11, 12], [12, 17], [15, 20], [17, 18], [18, 19], [19, 24]])
    await mark(a, b);
  await expect(lines).toHaveCount(10);
  await expect(paint).toHaveCount(12);
  await expect(glyph(page, 'A')).toHaveCount(2);
  await verify('correct');
  await key('Editor');
  await key('Letter');
  await page.getByRole('combobox', { name: 'Choose a letter' }).selectOption('B');
  await mark(8);
  await expect(glyph(page, 'B')).toHaveCount(3);
  await key('Undo');
  await expect(glyph(page, 'A')).toHaveCount(2);
  await key('Player');
  await verify('correct');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'letters.json', mimeType: 'application/json' });
  await expect(lines).toHaveCount(10);
  await expect(paint).toHaveCount(12);
  await expect(glyph(page, 'A')).toHaveCount(2);
  await verify('correct');
  await key('Editor');
  await key('Solve');
  await expect(page.locator('.solver-layer ~ .symbol-layer-problem [data-cell-glyph]')).toHaveCount(4);
});
