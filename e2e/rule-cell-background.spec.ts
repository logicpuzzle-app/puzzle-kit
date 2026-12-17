import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();
const backgrounds = (page: Page) => page.locator('.surface-layer-problem [fill="#d4d4d4"]');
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

test('an independent gray site stays white through clue edits, undo and file import', async ({ page }, info) => {
  const cell = await open(page, !!info.project.use.hasTouch, 'equal', 1, 6);
  await expect(backgrounds(page)).toHaveCount(12);
  await expect(clues(page)).toHaveCount(9);
  await button(page, 'Black').click();
  await cell(4, 0);
  await expect(paint(page)).toHaveCount(0);
  await cell(0, 1);
  await expect(paint(page)).toHaveCount(1);
  await button(page, 'Editor').click();
  await button(page, 'Gray cell').click();
  await cell(0, 1, true);
  await expect(backgrounds(page)).toHaveCount(13);
  await button(page, 'Player').click();
  await expect(paint(page)).toHaveCount(0);
  await button(page, 'Editor').click();
  await button(page, 'Undo').click();
  await expect(backgrounds(page)).toHaveCount(12);
  await button(page, 'Player').click();
  await expect(paint(page)).toHaveCount(1);
  await button(page, 'Undo').click();
  await button(page, 'Editor').click();
  await button(page, 'Gray cell').click();
  await cell(0, 0);
  await expect(backgrounds(page)).toHaveCount(11);
  await expect(clues(page)).toHaveCount(9);
  await cell(0, 0);
  await expect(backgrounds(page)).toHaveCount(12);
  await button(page, 'Surrounding runs').click();
  await cell(0, 0);
  await page.getByRole('button', { name: /^Delete Shaded runs/ }).click();
  await expect(backgrounds(page)).toHaveCount(12);
  await expect(clues(page)).toHaveCount(8);
  await button(page, 'Undo').click();
  await expect(clues(page)).toHaveCount(9);

  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Save with rules').click()]);
  const buffer = await readFile(await download.path());
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'sites.json', mimeType: 'application/json' });
  await expect(backgrounds(page)).toHaveCount(12);
  await expect(clues(page)).toHaveCount(9);
  await button(page, 'Player').click();
  await button(page, 'Check progress').click();
  await expect(page.locator('.rule-board-tools [data-result]')).toHaveAttribute('data-result', 'possible');
});

test('a gray cell changes how candidates are read, allowing shade on an unnumbered site', async ({ page }, info) => {
  const cell = await open(page, !!info.project.use.hasTouch, 'possible', 8, 5);
  await expect(backgrounds(page)).toHaveCount(1);
  await button(page, 'Black').click();
  await cell(3, 1);
  await expect(paint(page)).toHaveCount(0);
  await button(page, 'Editor').click();
  await button(page, 'Candidate digits').click();
  await cell(3, 1);
  const candidate = page.getByRole('textbox', { name: /^Candidate digits/ });
  await expect(candidate).toHaveValue('1,3,4,5');
  await candidate.fill('9,9');
  await page.getByRole('button', { name: /^Apply clue Candidate digits/ }).click();
  await expect(candidate).toHaveAttribute('aria-invalid', 'true');
  await page.getByRole('button', { name: /^Delete Candidate digits/ }).click();
  await expect(backgrounds(page)).toHaveCount(1);
  await button(page, 'Player').click();
  await button(page, 'Black').click();
  await cell(3, 1);
  await expect(paint(page)).toHaveCount(1);
  await button(page, 'Undo').click();
  await button(page, 'Undo').click();
  await expect(page.locator('.ring-hints [aria-label="1,3,4,5"]')).toHaveCount(1);
  await button(page, 'Check progress').click();
  await expect(page.locator('.rule-board-tools [data-result]')).toHaveAttribute('data-result', 'possible');
});
