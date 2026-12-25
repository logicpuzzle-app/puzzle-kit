import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

const marks = (page: Page) => page.locator('.symbol-layer-problem [data-vertex-clue]');
const values = (page: Page) => page.getByRole('group', { name: 'Dots in each group', exact: true });
const choose = (page: Page, text: string) => values(page).getByRole('button', { name: text, exact: true }).click();
async function tap(page: Page, touch: boolean, side: number, row: number, col: number) {
  const box = (await page.locator('.topology-grid-lines,.square-grid-lines').first().boundingBox())!;
  const x = box.x + col * box.width / side, y = box.y + row * box.height / side;
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

test('a four-way branch, lines, black dots and all clues survive reopening', async ({ page }, info) => {
  const touch = !!info.project.use.hasTouch;
  const { mark, key, verify, lines } = await playCellBoard(page, 'wired', 5, touch);
  const paint = page.locator('.surface-layer-answer [data-point-mark="filled"]');
  await expect(page.locator('[data-cell-guide]')).toHaveCount(25);
  await key('White');
  await mark(0);
  await expect(page.locator('[data-point-mark="open"]')).toHaveCount(1);
  await key('Undo');
  await key('Cell lines');
  for (const [a, b] of [[2, 7], [5, 6], [6, 7], [7, 8], [7, 12], [12, 17], [15, 16], [16, 17], [16, 21], [17, 22]])
    await mark(a, b);
  await expect(lines).toHaveCount(10);
  await verify('possible');
  await verify('incorrect');
  await key('Black');
  for (const i of [2, 5, 6, 7, 8, 12, 15, 16, 17, 21, 22]) await mark(i);
  await expect(paint).toHaveCount(11);
  await expect(marks(page)).toHaveCount(13);
  await verify('correct');
  await page.screenshot({ path: info.outputPath('branch.png') });
  await key('Cell lines');
  await mark(7, 2);
  await verify('incorrect');
  await key('Undo');
  await verify('correct');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'branch.json', mimeType: 'application/json' });
  await expect(lines).toHaveCount(10);
  await expect(paint).toHaveCount(11);
  await verify('correct');
  await key('Editor');
  await choose(page, '2,2');
  await tap(page, touch, 5, 4, 4);
  await key('Player');
  await verify('incorrect');
  await verify('conflict');
  await key('Editor');
  await key('Undo');
  await key('Player');
  await verify('correct');
});

test('zero, a missing clue and a repeated section differ and only interior intersections accept them', async ({ page }, info) => {
  const touch = !!info.project.use.hasTouch;
  const { key, verify } = await playCellBoard(page, 'wired', 5, touch);
  await key('Editor');
  const group = values(page), zero = marks(page).and(page.locator('[aria-label="0"]'));
  await expect(group.getByRole('button')).toHaveCount(12);
  await expect(zero).toHaveText('0');
  await expect(page.locator('.rule-board-tools input')).toHaveCount(0);
  await choose(page, '0');
  await tap(page, touch, 5, 4, 4);
  await expect(zero).toHaveCount(0);
  await expect(marks(page)).toHaveCount(12);
  await choose(page, '1,1,2');
  await tap(page, touch, 5, 0, 1);
  await expect(marks(page)).toHaveCount(12);
  await tap(page, touch, 5, 4, 4);
  const triple = marks(page).and(page.locator('[aria-label="1,1,2"]'));
  await expect(triple).toHaveText('112');
  await key('Undo');
  await expect(triple).toHaveCount(0);
  await key('Undo');
  await expect(zero).toHaveCount(1);
  await key('Player');
  await verify('possible');
});

test('three equal groups and all choices fit on a 320 pixel screen', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const touch = !!info.project.use.hasTouch;
  const { key } = await playCellBoard(page, 'wired', 6, touch, 81);
  await key('Editor');
  const triple = marks(page).and(page.locator('[aria-label="1,1,1"]'));
  await expect(triple).toHaveText('111');
  await expect(values(page).getByRole('button', { name: '1,1,1,1', exact: true })).toBeInViewport();
  await choose(page, '1,1,1,1');
  await tap(page, touch, 6, 2, 5);
  const four = marks(page).and(page.locator('[aria-label="1,1,1,1"]'));
  await expect(four).toHaveText('1111');
  await expect(triple).toHaveCount(0);
  await key('Undo');
  await expect(triple).toHaveText('111');
  await key('Solve');
  await expect(page.locator('.solver-layer line')).toHaveCount(26);
  await expect(page.locator('.solver-layer [data-point-mark="filled"]')).toHaveCount(27);
  await expect(triple).toHaveText('111');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('the intersection tool links the six readings of connected sections in both directions', async ({ page }) => {
  let installed = false;
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true;
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-wired');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const tool = page.locator('[data-source="kit"] [data-tool="tapa:node"]');
  const linked = page.locator('.rule-lines button.is-linked');
  await expect(tool.locator('code')).toHaveText('Dots in each group');
  await tool.click();
  await expect(linked).toHaveCount(6);
  await expect(linked.last()).toContainText('opposite sides');
  await linked.nth(3).click();
  await expect(tool).toHaveClass(/is-linked/);
});
