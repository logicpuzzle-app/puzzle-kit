import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();
const marks = (page: Page, clue: string) => page.locator('.line-layer-problem [data-pair-clue="' + clue + '"]');
const clues = (page: Page) => page.locator('.ring-hints > [aria-label]');
const paint = (page: Page) => page.locator('.surface-layer-answer > *');

async function open(page: Page, touch: boolean, example: string, side: number) {
  let installed = false;
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true;
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-' + example);
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  await page.locator('.rule-builtin').getByRole('combobox', { name: 'Example number' }).selectOption('1');
  await button(page, 'Play example').click();
  await expect(page.locator('.rule-workspace-bar')).toContainText('#1');
  return async (row: number, col: number) => {
    const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
    const box = (await grid.boundingBox())!;
    const x = box.x + (col + 0.5) * box.width / side, y = box.y + (row + 0.5) * box.height / side;
    if (touch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
}

async function draw(page: Page, size: number, x: number, y: number, across = false) {
  const box = (await page.locator('.topology-grid-lines,.square-grid-lines').first().boundingBox())!;
  const point = (c: number, r: number): [number, number] => [box.x + c * box.width / size, box.y + r * box.height / size];
  await page.mouse.move(...point(x, y));
  await page.mouse.down();
  await page.mouse.move(...point(x + Number(across), y + Number(!across)), { steps: 16 });
  await page.mouse.up();
}

async function check(page: Page, result: string) {
  await button(page, 'Check progress').click();
  await expect(page.locator('.rule-board-tools [data-result]')).toHaveAttribute('data-result', result);
}

test('a dot requires the same shade without drawing a room or fixing either cell', async ({ page }, info) => {
  const cell = await open(page, !!info.project.use.hasTouch, 'sameas', 5);
  const dots = marks(page, 'equal-dot');
  await expect(dots).toHaveCount(2);
  await expect(clues(page)).toHaveCount(6);
  await button(page, 'Black').click();
  await cell(3, 0);
  await button(page, 'White').click();
  await cell(3, 1);
  await check(page, 'conflict');
  await button(page, 'Undo').click();
  await check(page, 'possible');
  await button(page, 'Editor').click();
  await expect(button(page, 'Region borders')).toHaveCount(0);
  await expect(button(page, 'Different colors')).toHaveCount(0);
  await button(page, 'Same color dot').click();
  await draw(page, 5, 0, 3);
  await expect(dots).toHaveCount(2);
  await draw(page, 5, 1, 3);
  await expect(dots).toHaveCount(1);
  await draw(page, 5, 1, 3);
  await expect(dots).toHaveCount(2);
  await button(page, 'Surrounding runs').click();
  await cell(4, 1);
  const input = page.getByRole('textbox', { name: 'Shaded runs around this cell' });
  await expect(input).toHaveValue('4');
  await input.fill('2');
  await page.getByRole('button', { name: /^Apply clue Shaded runs/ }).click();
  await expect(dots).toHaveCount(2);
  await button(page, 'Undo').click();
  await button(page, 'Player').click();
  await expect(paint(page)).toHaveCount(1);
  await check(page, 'possible');
});

test('wall and gap replace each other at the same pair, survive history and reopen with numbers', async ({ page }, info) => {
  await open(page, !!info.project.use.hasTouch, 'borders', 6);
  const walls = marks(page, 'different-wall');
  const gaps = marks(page, 'equal-gap');
  await expect(walls).toHaveCount(2);
  await expect(gaps).toHaveCount(4);
  await button(page, 'Editor').click();
  await expect(button(page, 'Same color dot')).toHaveCount(0);
  await button(page, 'Different colors').click();
  // Both cells on this side have numbers and must stay white.
  await draw(page, 6, 0, 5, true);
  await expect(walls).toHaveCount(3);
  await expect(gaps).toHaveCount(3);
  await expect(clues(page)).toHaveCount(7);
  await button(page, 'Player').click();
  await check(page, 'conflict');
  await button(page, 'Undo').click();
  await check(page, 'possible');
  await button(page, 'Redo').click();
  await check(page, 'conflict');
  await button(page, 'Editor').click();
  await button(page, 'Same color gap').click();
  await draw(page, 6, 0, 5, true);
  await expect(walls).toHaveCount(2);
  await expect(gaps).toHaveCount(4);
  await button(page, 'Player').click();
  await check(page, 'possible');
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Save with rules').click()]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'pairs.json', mimeType: 'application/json' });
  await expect(walls).toHaveCount(2);
  await expect(gaps).toHaveCount(4);
  await expect(clues(page)).toHaveCount(7);
  await check(page, 'possible');
});
