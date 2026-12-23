import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

const holes = (page: Page) => page.locator('.symbol-layer-problem > g');

test('the editor changes the outline and keeps it when switching back to the player', async ({ page, isMobile }) => {
  const { mark, key, paint, verify } = await playCellBoard(page, 'meta', 4, isMobile);
  await expect(holes(page)).toHaveCount(6);
  await key('Editor');
  const tool = page.getByRole('button', { name: 'Excluded cell' });
  await expect(tool).toHaveAttribute('aria-pressed', 'true');
  await mark(1);
  await expect(holes(page)).toHaveCount(5);
  await key('Undo');
  await expect(holes(page)).toHaveCount(6);
  await key('Redo');
  await expect(holes(page)).toHaveCount(5);
  await mark(1);
  await expect(holes(page)).toHaveCount(6);
  await key('Player');
  await key('Black');
  for (const slot of [1, 7, 8, 9, 12, 13]) await mark(slot);
  await expect(paint).toHaveCount(0);
  await mark(11);
  await verify('possible');
  await mark(14);
  await verify('incorrect');
  await mark(15);
  await verify('correct');
});

test('a sparse board retains the solution after saving and rejects an answer outside the board', async ({ page, isMobile }) => {
  const { mark, key, paint, verify } = await playCellBoard(page, 'meta', 5, isMobile, 100);
  await expect(holes(page)).toHaveCount(9);
  await expect(page.getByText('Find the missing clue. Submit just the shading.')).toBeVisible();
  await key('Black');
  await mark(5);
  await verify('conflict');
  await key('Undo');
  for (const slot of [13, 14, 19, 23, 24]) await mark(slot);
  await verify('correct');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const doc = JSON.parse((await readFile(await download.path())).toString('utf8'));
  const { problem, answer } = doc.board.state;
  const [slash] = Object.values<{ cellId: string }>(problem.symbols);
  const [fill] = Object.values<{ cellId: string }>(answer.surfaces);
  const before = fill.cellId;
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const load = () => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: Buffer.from(JSON.stringify(doc)), name: 'shape.json', mimeType: 'application/json',
  });
  fill.cellId = slash.cellId;
  await load();
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  fill.cellId = before;
  await load();
  await expect(holes(page)).toHaveCount(9);
  await expect(paint).toHaveCount(5);
  await verify('correct');
});

test('the outline tool links the board geometry, placement and sentences in both directions', async ({ page }) => {
  let installed = false;
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true;
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-meta');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const outline = page.locator('[data-source="kit"] [data-tool="unused"]');
  const rules = page.locator('[data-source="program"] button');
  const lines = page.locator('.rule-lines li');
  const original = await lines.allTextContents();
  await outline.click();
  await expect(rules.filter({ hasText: 'one-more-hint' })).toHaveClass(/is-linked/);
  await expect(rules.filter({ hasText: 'grid-and-choices' })).toHaveClass(/is-linked/);
  await expect(rules.filter({ hasText: 'noSquare' })).not.toHaveClass(/is-linked/);
  expect(await page.locator('.rule-lines button.is-linked').allTextContents()).toEqual([1, 2, 3, 6].map(n => original[n - 1]));
  for (const n of [1, 2, 3, 6]) {
    await lines.nth(n - 1).locator('button').first().click();
    await expect(outline).toHaveClass(/is-linked/);
  }
  expect(await lines.allTextContents()).toEqual(original);
});
