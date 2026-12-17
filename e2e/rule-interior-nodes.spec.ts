import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();
const marks = (page: Page, value?: string) => page.locator('.symbol-layer-problem [data-vertex-clue' +
  (value ? '="' + value + '"' : '') + ']');
const clues = (page: Page) => page.locator('.ring-hints > [aria-label]');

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
    const x = box.x + col * box.width / side, y = box.y + row * box.height / side;
    if (touch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
}

test('a reflection center is limited to an internal vertex while number cells stay editable', async ({ page }, info) => {
  const tap = await open(page, !!info.project.use.hasTouch, 'symmetric', 6);
  await button(page, 'Editor').click();
  const dot = button(page, 'Symmetry center');
  const centers = marks(page, 'center');
  await dot.click();
  await expect(centers).toHaveCount(2);
  await expect(clues(page)).toHaveCount(6);
  await tap(0, 2);
  await tap(3, 0);
  await tap(2.5, 2.5);
  await expect(centers).toHaveCount(2);
  await tap(1, 4);
  await expect(centers).toHaveCount(1);
  await tap(2, 4);
  await expect(centers).toHaveCount(2);
  await button(page, 'Undo').click();
  await button(page, 'Undo').click();
  await expect(centers).toHaveCount(2);
  await button(page, 'Surrounding runs').click();
  await tap(0.5, 0.5);
  const input = page.getByRole('textbox', { name: 'Shaded runs around this cell' });
  await expect(input).toHaveValue('3');
  await input.fill('1');
  await page.getByRole('button', { name: /^Apply clue Shaded runs/ }).click();
  await expect(centers).toHaveCount(2);
  await button(page, 'Undo').click();
  await button(page, 'Player').click();
  await button(page, 'Check progress').click();
  await expect(page.locator('.rule-board-tools [data-result]')).toHaveAttribute('data-result', 'possible');
});

test('zero is a visible turn count, survives a replacement, deletion and reopening', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 815 });
  const tap = await open(page, !!info.project.use.hasTouch, 'turns', 5);
  const zero = marks(page, 'turn-0'), three = marks(page, 'turn-3');
  await expect(zero).toHaveText('0');
  await expect(three).toHaveText('3');
  await expect(marks(page)).toHaveCount(4);
  await expect(clues(page)).toHaveCount(3);
  await button(page, 'Editor').click();
  const group = page.getByRole('group', { name: 'Turns around the vertex' });
  const key = (value: string) => group.getByRole('button', { name: value, exact: true });
  await key('3').click();
  const positions = await group.locator('button').evaluateAll(els => els.map(el => el.getBoundingClientRect().top));
  expect(positions).toHaveLength(4);
  expect(new Set(positions).size).toBe(1);
  await tap(0, 1);
  await expect(marks(page)).toHaveCount(4);
  await tap(1, 1);
  await expect(three).toHaveCount(2);
  await expect(zero).toHaveCount(0);
  await expect(marks(page)).toHaveCount(4);
  await button(page, 'Undo').click();
  await expect(zero).toHaveCount(1);
  await key('0').click();
  await tap(1, 1);
  await expect(marks(page)).toHaveCount(3);
  await tap(1, 1);
  await expect(zero).toHaveCount(1);
  await button(page, 'Player').click();
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Save with rules').click()]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'intersections.json', mimeType: 'application/json' });
  await expect(zero).toHaveText('0');
  await expect(marks(page)).toHaveCount(4);
  await expect(clues(page)).toHaveCount(3);
  await button(page, 'Check progress').click();
  await expect(page.locator('.rule-board-tools [data-result]')).toHaveAttribute('data-result', 'possible');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
