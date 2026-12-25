import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

const stations = (page: Page) => page.locator('.symbol-layer-problem [data-cell-glyph="駅"]');
const entries = ['TAPA – TARTU = 2', 'TAPA – NARVA = 8', 'TARTU – NARVA = 7'];

test('tapatapa shows the distances while solving and restores the submitted shading', async ({ page, isMobile }) => {
  const { mark, key, verify, paint } = await playCellBoard(page, 'tapatapa', 5, isMobile);
  await expect(stations(page)).toHaveCount(3);
  const distances = page.locator('[data-board-list="stationDistances"]');
  for (const line of entries) await expect(distances).toContainText(line);
  await key('Black');
  await mark(6);
  await expect(paint).toHaveCount(0);
  for (const slot of [2, 3, 4, 9, 13, 14, 17, 18]) await mark(slot);
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const doc = JSON.parse((await readFile(await download.path())).toString('utf8'));
  const problem = doc.board.state.problem;
  expect(problem.ruleParameters.list).toEqual(entries);
  expect(Object.values<{ symbolType: string }>(problem.symbols).map(s => s.symbolType)).toEqual(Array(3).fill('text-clue:駅'));
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const load = () => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: Buffer.from(JSON.stringify(doc)), name: 'cities.json', mimeType: 'application/json',
  });
  problem.ruleParameters.list[0] = 'TAPA – TARTU = 0';
  await load();
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  problem.ruleParameters.list = entries;
  await load();
  await expect(stations(page)).toHaveCount(3);
  await verify('correct');
});

test('tapatapa keeps partial edits separate and resolves names across all rows', async ({ page, isMobile }) => {
  const { mark, key } = await playCellBoard(page, 'tapatapa', 5, isMobile);
  await key('Editor');
  const text = page.getByRole('textbox', { name: 'Distances between cities' });
  await expect(text).toHaveValue(entries.join('\n'));
  await key('Stations');
  await mark(0);
  await expect(stations(page)).toHaveCount(4);
  await key('Undo');
  await expect(stations(page)).toHaveCount(3);
  await text.fill('A - B = 2\nB - A = 2');
  await key('Apply list');
  await expect(text).toHaveAttribute('aria-invalid', 'true');
  await text.fill('大阪-札幌=７\n東京-札幌=8\n東京-大阪=2');
  await key('Apply list');
  const normalized = '大阪 – 札幌 = 7\n東京 – 札幌 = 8\n東京 – 大阪 = 2';
  await expect(text).toHaveValue(normalized);
  await key('Undo');
  await expect(text).toHaveValue(entries.join('\n'));
  await key('Redo');
  await expect(text).toHaveValue(normalized);
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(stations(page)).toHaveCount(3);
  await expect(page.locator('[data-board-list="stationDistances"]')).toContainText('東京 – 大阪 = 2');
});

test('tapatapa resizes by position and keeps the city table independent of the width', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'tapatapa', 5, isMobile);
  await key('Editor');
  await key('Grid Settings');
  const size = page.getByRole('combobox', { name: 'Size', exact: true });
  await expect(size.locator('option')).toHaveText(['5 × 5', '6 × 6', '7 × 7']);
  await size.selectOption('7');
  await key('Apply');
  await expect(stations(page)).toHaveCount(3);
  const grid = (await page.locator('.topology-grid-lines,.square-grid-lines').first().boundingBox())!;
  const points = await stations(page).evaluateAll((els, grid) => els.map(e => {
    const box = e.getBoundingClientRect();
    return [Math.floor(7 * (box.x + box.width / 2 - grid.x) / grid.width),
      Math.floor(7 * (box.y + box.height / 2 - grid.y) / grid.height)];
  }), grid);
  expect(points.sort()).toEqual([[1, 1], [1, 2], [4, 4]]);
  await expect(page.getByRole('textbox', { name: 'Distances between cities' })).toHaveValue(entries.join('\n'));
  await key('Undo');
  await expect(stations(page)).toHaveCount(3);
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
});
