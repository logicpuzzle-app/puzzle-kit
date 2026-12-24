import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();
const circles = (page: Page, color: 'white' | 'black') => page.locator('.symbol-layer-problem [data-circle-clue="' + color + '"]');
const clues = (page: Page) => page.locator('.ring-hints > [aria-label]');
const paint = (page: Page) => page.locator('.surface-layer-answer > *');

async function open(page: Page, touch: boolean, example: string, index: number, side: number) {
  let installed = false;
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true;
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-' + example);
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  await page.locator('.rule-builtin').getByRole('combobox', { name: 'Example number' }).selectOption(String(index));
  await button(page, 'Play example').click();
  await expect(page.locator('.rule-workspace-bar')).toContainText('#' + index);
  return async (row: number, col: number, right = false) => {
    const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
    const box = (await grid.boundingBox())!;
    const x = box.x + (col + 0.5) * box.width / side, y = box.y + (row + 0.5) * box.height / side;
    if (touch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y, { button: right ? 'right' : 'left' });
  };
}

test('an open or filled circle is a clue about a path and leaves the player free to shade the cell', async ({ page }, info) => {
  const cell = await open(page, !!info.project.use.hasTouch, 'dutch', 1, 6);
  await expect(circles(page, 'white')).toHaveCount(4);
  await expect(circles(page, 'black')).toHaveCount(5);
  await button(page, 'Black').click();
  await cell(0, 2);
  await cell(1, 1);
  await cell(0, 1);
  await expect(paint(page)).toHaveCount(2);
  await expect(circles(page, 'black').first()).toHaveAttribute('stroke', '#ffffff');
  await button(page, 'Undo').click();
  await button(page, 'Undo').click();

  // A dot at the center of a filled circle would be unreadable.
  await button(page, 'White').click();
  await cell(0, 2);
  const dot = page.locator('.surface-layer-answer circle');
  await expect(dot).toHaveCount(1);
  const visible = await dot.evaluate(el => {
    const r = el.getBoundingClientRect();
    const grid = document.querySelector('.topology-grid-lines,.square-grid-lines')!.getBoundingClientRect();
    const dx = grid.width / 6, dy = grid.height / 6;
    return r.left > grid.left + 2 * dx && r.right < grid.left + 3 * dx &&
      r.top > grid.top && r.bottom < grid.top + dy &&
      Math.hypot(r.x + r.width / 2 - grid.left - 2.5 * dx, r.y + r.height / 2 - grid.top - dy / 2) > dx * 0.38;
  });
  expect(visible).toBe(true);
  await button(page, 'Editor').click();
  await button(page, 'White circle').click();
  await cell(0, 2);
  await expect(circles(page, 'white')).toHaveCount(5);
  await expect(circles(page, 'black')).toHaveCount(4);
  await button(page, 'Undo').click();
  await expect(circles(page, 'black')).toHaveCount(5);
  await expect(circles(page, 'white')).toHaveCount(4);
  await button(page, 'Black circle').click();
  await cell(1, 1);
  await expect(circles(page, 'black')).toHaveCount(6);
  await button(page, 'Undo').click();
  await expect(circles(page, 'white')).toHaveCount(4);
  await button(page, 'Player').click();
  await expect(dot).toHaveCount(1);
  await button(page, 'Undo').click();
  await expect(dot).toHaveCount(0);
  await button(page, 'Check progress').click();
  await expect(page.locator('.rule-board-tools [data-result]')).toHaveAttribute('data-result', 'possible');
});

test('an endpoint is a single open circle, interchangeable with a number and kept in the rule file', async ({ page }, info) => {
  const cell = await open(page, !!info.project.use.hasTouch, 'golemgrad', 1, 5);
  await button(page, 'Black').click();
  await cell(2, 1);
  await expect(paint(page)).toHaveCount(1);
  await button(page, 'Editor').click();
  await expect(button(page, 'Black circle')).toHaveCount(0);
  await button(page, 'White circle').click();
  await cell(3, 0);
  await expect(circles(page, 'white')).toHaveCount(5);
  await expect(clues(page)).toHaveCount(1);
  await button(page, 'Undo').click();
  await expect(clues(page)).toHaveCount(2);
  await expect(circles(page, 'white')).toHaveCount(4);
  await cell(2, 1);
  await expect(circles(page, 'white')).toHaveCount(3);
  await button(page, 'Undo').click();
  await expect(circles(page, 'white')).toHaveCount(4);
  await button(page, 'Surrounding runs').click();
  await cell(2, 1);
  await page.getByRole('textbox', { name: 'Shaded runs around this cell' }).fill('2');
  await page.getByRole('button', { name: /^Apply clue Shaded runs/ }).click();
  await expect(circles(page, 'white')).toHaveCount(3);
  await button(page, 'Undo').click();
  await expect(circles(page, 'white')).toHaveCount(4);
  await button(page, 'Player').click();
  await expect(paint(page)).toHaveCount(1);
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Save with rules').click()]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'circles.json', mimeType: 'application/json' });
  await expect(circles(page, 'white')).toHaveCount(4);
  await expect(paint(page)).toHaveCount(1);
  await button(page, 'Check progress').click();
  await expect(page.locator('.rule-board-tools [data-result]')).toHaveAttribute('data-result', 'possible');
});
