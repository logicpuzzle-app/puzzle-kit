import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

const gray = (page: Page) => page.locator('.surface-layer-problem polygon,.surface-layer-problem rect');
const hints = (page: Page) => page.locator('.number-layer-problem g[aria-label]');

test('a blank gray cell can meet a clue without filling in its missing digit', async ({ page, isMobile }) => {
  const { key, mark, paint, verify } = await playCellBoard(page, 'telescopic', 5, isMobile, 68, 10);
  await expect(gray(page)).toHaveCount(6);
  await expect(hints(page)).toHaveCount(5);
  await expect(page.locator('[data-pair-grid]')).toHaveCount(1);
  await key('Black');
  // The gap, the strip below the small grid, and the blank gray square.
  for (const slot of [4, 24, 40, 42, 33]) await mark(slot);
  await expect(paint).toHaveCount(0);
  for (const slot of [13, 21, 22, 23, 30, 31, 6, 9, 16, 17, 19, 27, 29, 37, 38, 39, 48]) await mark(slot);
  await verify('possible');
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const doc = JSON.parse((await readFile(await download.path())).toString('utf8'));
  const problem = doc.board.state.problem;
  const [number] = Object.values<{ cellId: string }>(problem.numbers);
  const linked = Object.values<{ id: string; cellId: string }>(problem.surfaces).find(s => s.cellId === number.cellId)!;
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const load = () => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: Buffer.from(JSON.stringify(doc)), name: 'overlay.json', mimeType: 'application/json',
  });
  delete problem.surfaces[linked.id];
  await load();
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  problem.surfaces[linked.id] = linked;
  await load();
  await verify('correct');
  await expect(gray(page)).toHaveCount(6);
  await expect(paint).toHaveCount(17);
});

test('the editor treats zero and a blank gray cell as different inputs', async ({ page, isMobile }) => {
  const { key, mark, verify } = await playCellBoard(page, 'telescopic', 4, isMobile, 14, 8);
  await key('Editor');
  await key('Digits to overlay');
  await mark(3);
  const tools = page.locator('.rule-board-tools');
  const input = tools.locator('input[type=text]');
  await expect(input).toHaveCount(0);
  await mark(0);
  await expect(input).toHaveValue('');
  await input.fill('0');
  await key('Apply clue Digits to overlay');
  await expect(hints(page)).toHaveCount(6);
  await expect(gray(page)).toHaveCount(6);
  await key('Undo');
  await expect(hints(page)).toHaveCount(5);
  await key('Gray cells to overlay');
  await mark(7);
  await expect(hints(page)).toHaveCount(4);
  await expect(gray(page)).toHaveCount(5);
  await key('Undo');
  await expect(gray(page)).toHaveCount(6);
  await key('Player');
  await key('Black');
  for (const slot of [8, 9, 16, 21, 29, 30]) await mark(slot);
  await verify('correct');
});

test('each grid keeps its own clues and answer when the small panel grows', async ({ page, isMobile }) => {
  const { key, mark, markOn, verify, paint } = await playCellBoard(page, 'telescopic', 4, isMobile, 1, 8);
  await key('Black');
  await mark(1);
  await mark(22);
  await key('Editor');
  const size = page.getByRole('combobox', { name: 'Size', exact: true });
  await key('Grid Settings');
  await size.selectOption('5x10');
  await key('Apply');
  await expect(gray(page)).toHaveCount(4);
  await expect(hints(page)).toHaveCount(4);
  await key('Player');
  await key('Black');
  await markOn(5, 10)(27);
  await expect(paint).toHaveCount(1);
  await key('Undo');
  await key('Editor');
  await key('Grid Settings');
  await size.selectOption('4x8');
  await key('Apply');
  await key('Player');
  await key('Black');
  await expect(paint).toHaveCount(2);
  for (const slot of [2, 30, 31]) await mark(slot);
  await verify('correct');
});
