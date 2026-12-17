import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

const hints = (page: Page) => page.locator('.symbol-layer-problem [data-boundary-run]');
async function tap(page: Page, touch: boolean, side: number, row: number, col: number) {
  const board = page.locator('.topology-grid-lines,.square-grid-lines').first();
  const box = (await board.boundingBox())!;
  const x = box.x + col * box.width / side, y = box.y + row * box.height / side;
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

test('borderline checks the shaded cells and keeps boundary hints on reopening', async ({ page, isMobile }) => {
  const { mark, key, verify } = await playCellBoard(page, 'borderline', 6, isMobile);
  await expect(hints(page)).toHaveCount(9);
  await expect(page.locator('.symbol-layer-problem [data-boundary-run="2,2"]')).toHaveCount(1);
  await key('Black');
  for (const slot of [2, 3, 4, 6, 7, 9, 13, 14, 15, 16, 18, 19, 22, 23, 25, 27, 28, 30, 31, 33]) await mark(slot);
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const doc = JSON.parse((await readFile(await download.path())).toString('utf8'));
  const symbols = Object.values<{ pointType: string; symbolType: string }>(doc.board.state.problem.symbols);
  expect(symbols.filter(x => x.pointType === 'edge')).toHaveLength(3);
  expect(symbols.filter(x => x.pointType === 'vertex')).toHaveLength(6);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const load = () => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: Buffer.from(JSON.stringify(doc)), name: 'runs.json', mimeType: 'application/json',
  });
  const type = symbols[0].symbolType;
  symbols[0].symbolType = 'boundary-run-5,5';
  await load();
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  symbols[0].symbolType = type;
  await load();
  await expect(hints(page)).toHaveCount(9);
  await verify('correct');
});

test('borderline edits an edge and its endpoint independently and restores a group in one undo', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'borderline', 6, isMobile);
  await key('Editor');
  const pick = page.getByRole('combobox', { name: 'Number group' });
  await expect(pick.locator('option')).toHaveCount(23);
  const zero = page.locator('.symbol-layer-problem [data-boundary-run="0"]');
  await key('Edge clues');
  await pick.selectOption('0');
  await tap(page, isMobile, 6, 1, .5);
  await expect(zero).toHaveCount(1);
  await expect(hints(page)).toHaveCount(9);
  await key('Intersection clues');
  await tap(page, isMobile, 6, 1, 1);
  await expect(zero).toHaveCount(2);
  await expect(hints(page)).toHaveCount(10);
  await pick.selectOption('1,1,1,1');
  await tap(page, isMobile, 6, 1, 1);
  await expect(zero).toHaveCount(1);
  await expect(page.locator('.symbol-layer-problem [data-boundary-run="1,1,1,1"] text')).toHaveCount(4);
  await key('Undo');
  await expect(zero).toHaveCount(2);
  await pick.selectOption('0');
  await tap(page, isMobile, 6, 1, 1);
  await expect(zero).toHaveCount(1);
  await tap(page, isMobile, 6, 0, 1);
  await key('Edge clues');
  await tap(page, isMobile, 6, 0, 1.5);
  await expect(hints(page)).toHaveCount(9);
  await pick.selectOption('2');
  await tap(page, isMobile, 6, 1, .5);
  await expect(zero).toHaveCount(0);
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(20);
});

test('borderline resizes by position and preserves explicit zero and triple clues', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'borderline', 6, isMobile, 13);
  await key('Editor');
  const triple = page.locator('.symbol-layer-problem [data-boundary-run="1,1,3"]');
  const zero = page.locator('.symbol-layer-problem [data-boundary-run="0"]');
  await expect(triple).toHaveCount(1);
  await expect(zero).toHaveCount(2);
  await key('Grid Settings');
  const size = page.getByRole('combobox', { name: 'Size', exact: true });
  await expect(size.locator('option')).toHaveText(['6 × 6', '8 × 8', '10 × 10']);
  await size.selectOption('8');
  await key('Apply');
  await expect(hints(page)).toHaveCount(9);
  await expect(zero).toHaveCount(2);
  await key('Edge clues');
  await page.getByRole('combobox', { name: 'Number group' }).selectOption('1,1,3');
  await tap(page, isMobile, 8, 1.5, 4);
  await expect(triple).toHaveCount(0);
  await key('Undo');
  await expect(triple).toHaveCount(1);
  await key('Undo');
  await expect(hints(page)).toHaveCount(9);
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
});
