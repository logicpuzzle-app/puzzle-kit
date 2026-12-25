import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

const fish = (page: Page) => page.locator('.symbol-layer-problem [data-cell-glyph="🐟"]');
const outside = (page: Page) => page.getByRole('combobox', { name: 'Path length in cells' });
const lengthAt = (page: Page, side: string, index: number) =>
  page.locator('[data-clue-side="' + side + '"][data-clue-index="' + index + '"]');

test('only the shading counts on submission, even after reopening a contradictory path', async ({ page }, info) => {
  const { key, verify, mark, paint, lines } = await playCellBoard(page, 'anglers', 5, !!info.project.use.hasTouch);
  const note = page.getByText(/Lines are optional/);
  await expect(note).toBeVisible();
  await expect(fish(page)).toHaveCount(3);
  await verify('incorrect');
  await key('Black');
  for (const n of [1, 2, 3, 4, 5, 6, 8, 10, 13, 18, 19]) await mark(n);
  await expect(paint).toHaveCount(11);
  await verify('correct');
  await verify('possible');
  await key('Cell lines');
  await mark(0, 1);
  await verify('conflict');
  await verify('correct');
  await expect(note).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await file.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ name: 'path.json', mimeType: 'application/json', buffer });
  await expect(fish(page)).toHaveCount(3);
  await expect(lengthAt(page, 'right', 0)).toHaveText('6');
  await expect(lines).toHaveCount(1);
  await verify('conflict');
  await verify('correct');
  await key('Cell lines');
  await mark(0, 1);
  for (const [a, b] of [[1, 2], [3, 4], [3, 8], [5, 6], [5, 10], [8, 13], [13, 18], [18, 19]]) await mark(a, b);
  await expect(lines).toHaveCount(8);
  await verify('possible');
  await verify('correct');
  await key('Black');
  await mark(19);
  await verify('incorrect');
});

test('the editor keeps fish, outside distances and white clues separate across undo', async ({ page }, info) => {
  const { key, mark, verify } = await playCellBoard(page, 'anglers', 5, !!info.project.use.hasTouch);
  await key('Editor');
  await expect(page.locator('.ring-hints > [aria-label]')).toHaveCount(1);
  await key('Fish');
  await mark(2);
  await expect(fish(page)).toHaveCount(2);
  await key('Undo');
  await expect(fish(page)).toHaveCount(3);
  await mark(0);
  await expect(fish(page)).toHaveCount(4);
  await key('Undo');
  await page.getByRole('combobox', { name: 'Side of grid' }).selectOption('right');
  await expect(outside(page)).toHaveValue('6');
  await expect(outside(page).locator('option')).toHaveCount(26);
  await outside(page).selectOption('25');
  await expect(lengthAt(page, 'right', 0)).toHaveText('25');
  await expect(lengthAt(page, 'top', 1)).toHaveText('2');
  await key('Undo');
  await expect(lengthAt(page, 'right', 0)).toHaveText('6');
  await expect(page.locator('.ring-hints > [aria-label]')).toHaveCount(1);
  await key('Player');
  await verify('possible');
});

test('a path longer than a side stays visible on a narrow screen and in solver mode', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const { key } = await playCellBoard(page, 'anglers', 7, !!info.project.use.hasTouch, 84);
  await key('Editor');
  await page.getByRole('combobox', { name: 'Side of grid' }).selectOption('left');
  const row = page.getByRole('combobox', { name: 'Row or column number' });
  await row.selectOption({ label: '6' });
  await expect(row).toHaveValue('5');
  await expect(outside(page)).toHaveValue('9');
  await expect(outside(page)).toBeInViewport();
  await expect(lengthAt(page, 'left', 5)).toBeInViewport();
  await key('Solve');
  await expect(page.locator('.solver-layer line')).toHaveCount(16);
  await expect(page.locator('.solver-layer polygon,.solver-layer rect')).toHaveCount(19);
  await expect(fish(page)).toHaveCount(3);
  await expect(lengthAt(page, 'bottom', 5)).toHaveText('6');
  await expect(lengthAt(page, 'top', 6)).toHaveText('4');
  await expect(lengthAt(page, 'left', 5)).toHaveText('9');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('the length and fish tools link only to their corresponding rule sentences', async ({ page }) => {
  let installed = false;
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true;
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-anglers');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const targets = page.locator('[data-source="kit"] [data-tool="tapa:sym"]');
  const lengths = page.locator('[data-source="kit"] [data-tool="tapa:out"]');
  const linked = page.locator('.rule-lines button.is-linked');
  await expect(targets.locator('code')).toHaveText('Fish');
  await expect(lengths.locator('code')).toHaveText('Path length in cells');
  await targets.click();
  await expect(linked).toHaveCount(5);
  await expect(linked.nth(3)).toContainText('Shade every cell');
  await lengths.click();
  await expect(linked).toHaveCount(5);
  await expect(linked.nth(2)).toContainText('Each outside number');
  await linked.nth(2).click();
  await expect(lengths).toHaveClass(/is-linked/);
  await expect(targets).not.toHaveClass(/is-linked/);
});
