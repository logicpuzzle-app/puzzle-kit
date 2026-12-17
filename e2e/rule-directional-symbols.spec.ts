import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();
const arrows = (page: Page, token?: string) => page.locator('.symbol-layer-problem [data-arrow-clue' +
  (token ? '="arrow:' + token + '"' : '') + ']');
const clues = (page: Page) => page.locator('.ring-hints > [aria-label]');
const paint = (page: Page) => page.locator('.surface-layer-answer > *');

async function open(page: Page, touch: boolean) {
  const side = 6;
  let installed = false;
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true;
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-arrows');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  await page.locator('.rule-builtin').getByRole('combobox', { name: 'Example number' }).selectOption('1');
  await button(page, 'Play example').click();
  await expect(page.locator('.rule-workspace-bar')).toContainText('#1');
  return async (row: number, col: number, right = false) => {
    const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
    const box = (await grid.boundingBox())!;
    const x = box.x + (col + 0.5) * box.width / side, y = box.y + (row + 0.5) * box.height / side;
    if (touch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y, { button: right ? 'right' : 'left' });
  };
}

test('locks both kinds, changes one arrow per action and stores the eight directions with the board', async ({ page }, info) => {
  const touch = !!info.project.use.hasTouch;
  if (touch) await page.setViewportSize({ width: 320, height: 700 });
  const cell = await open(page, touch);
  await expect(arrows(page)).toHaveCount(6);
  await expect(arrows(page, 'white:down').locator('polygon')).toHaveAttribute('fill', '#ffffff');
  await expect(arrows(page, 'black:upLeft').locator('polygon')).toHaveAttribute('fill', '#000000');
  await button(page, 'Black').click();
  await cell(1, 4);
  await cell(2, 2);
  await expect(paint(page)).toHaveCount(0);
  await cell(0, 0);
  await expect(paint(page)).toHaveCount(1);
  await button(page, 'Editor').click();
  await button(page, 'Black arrow').click();
  await expect(page.getByRole('group', { name: 'Arrow direction' }).getByRole('button')).toHaveCount(8);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await button(page, 'Up right').click();
  await cell(1, 4);
  await expect(arrows(page, 'black:upRight')).toHaveCount(1);
  await expect(arrows(page, 'black:upLeft')).toHaveCount(0);
  await expect(arrows(page)).toHaveCount(6);
  await button(page, 'White arrow').click();
  await expect(button(page, 'Up right')).toHaveAttribute('aria-pressed', 'true');
  await cell(1, 4);
  await expect(arrows(page, 'white:upRight')).toHaveCount(1);
  await button(page, 'Undo').click();
  await expect(arrows(page, 'black:upRight')).toHaveCount(1);
  await button(page, 'Undo').click();
  await expect(arrows(page, 'black:upLeft')).toHaveCount(1);
  await button(page, 'Down').click();
  await cell(2, 2);
  await expect(arrows(page)).toHaveCount(5);
  await cell(2, 2);
  await expect(arrows(page, 'white:down')).toHaveCount(1);
  // Removing and drawing it again created two separate history entries.
  await button(page, 'Undo').click();
  await expect(arrows(page)).toHaveCount(5);
  await button(page, 'Undo').click();
  await expect(arrows(page, 'white:down')).toHaveCount(1);
  await cell(0, 4);
  await expect(arrows(page)).toHaveCount(7);
  await expect(clues(page)).toHaveCount(5);
  await button(page, 'Undo').click();
  await expect(clues(page)).toHaveCount(6);
  await cell(0, 0);
  await expect(paint(page)).toHaveCount(0);
  await button(page, 'Undo').click();
  await button(page, 'Player').click();
  await expect(paint(page)).toHaveCount(1);
  await button(page, 'Undo').click();
  await expect(paint(page)).toHaveCount(0);

  await button(page, 'Editor').click();
  await button(page, 'White arrow').click();
  await button(page, 'Down left').click();
  await cell(1, 4);
  await expect(arrows(page, 'white:downLeft')).toHaveCount(1);
  await button(page, 'Player').click();
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Save with rules').click()]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'arrows.json', mimeType: 'application/json' });
  await expect(arrows(page)).toHaveCount(6);
  await expect(arrows(page, 'white:down')).toHaveCount(1);
  await expect(arrows(page, 'white:downLeft')).toHaveCount(1);
  await button(page, 'Editor').click();
  await button(page, 'Black arrow').click();
  await button(page, 'Up left').click();
  await cell(1, 4);
  await expect(arrows(page, 'black:upLeft')).toHaveCount(1);
  await button(page, 'Player').click();
  await button(page, 'Check progress').click();
  await expect(page.locator('.rule-board-tools [data-result]')).toHaveAttribute('data-result', 'possible');
});
