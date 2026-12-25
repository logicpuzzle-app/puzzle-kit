import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

test('mastermind keeps zero counts, marks a double black as a conflict and accepts the two solutions together', async ({ page, isMobile }) => {
  const { key, mark, verify, paint } = await playCellBoard(page, 'mastermind', 4, isMobile, 1, 8);
  await expect(page.locator('.rule-board-tools')).toContainText('black in both grids');
  await expect(page.locator('.topology-grid-lines line[stroke-width="3"]')).toHaveCount(4);
  const counts = page.locator('.outside-clue-layer [data-clue-side="right"] text');
  await expect(counts).toHaveText(['0', '0', '0', '0']);
  await expect(page.locator('.ring-hints > g[aria-label]')).toHaveCount(5);
  await key('Black');
  for (const site of [5, 7, 8, 17, 30]) await mark(site);
  await expect(paint).toHaveCount(0);
  await mark(4);
  await verify('possible');
  await mark(0);
  await verify('conflict');
  await key('Undo');
  await verify('possible');
  for (const site of [12, 13, 14, 16, 22, 23, 24, 31]) await mark(site);
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  await verify('correct');
});

test('mastermind moves a row count across the two grids and saves a blank separately from zero', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'mastermind', 6, isMobile, 31, 12);
  await key('Editor');
  const tools = page.locator('.rule-board-tools');
  const side = tools.getByRole('combobox', { name: 'Side of grid' });
  const index = tools.getByRole('combobox', { name: 'Row or column number' });
  const count = tools.getByRole('combobox', { name: 'Columns black in both grids' });
  await expect(side.locator('option')).toHaveText(['Right · row', 'Left · row']);
  await expect(index.locator('option')).toHaveCount(6);
  await expect(count.locator('option')).toHaveCount(8);
  await expect(count).toHaveValue('2');
  const position = (edge: string, row: number) =>
    page.locator('.outside-clue-layer [data-clue-side="' + edge + '"][data-clue-index="' + row + '"] text');
  await count.selectOption('');
  await expect(position('right', 0)).toHaveCount(0);
  await side.selectOption('left');
  await count.selectOption('2');
  await expect(position('left', 0)).toHaveText('2');
  await expect(position('right', 4)).toHaveText('0');
  await key('Undo');
  await expect(position('left', 0)).toHaveCount(0);
  await key('Redo');
  await expect(position('left', 0)).toHaveText('2');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await download.path());
  const doc = JSON.parse(buffer.toString('utf8'));
  const records = Object.values(doc.board.state.problem.rowClues) as { values: number[] }[];
  expect(records).toHaveLength(6);
  records[0].values = [7];
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const open = (data: Buffer) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: data, name: 'rows.json', mimeType: 'application/json',
  });
  await open(Buffer.from(JSON.stringify(doc)));
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
  await open(buffer);
  await expect(position('left', 0)).toHaveText('2');
  await expect(position('right', 0)).toHaveCount(0);
  await expect(position('right', 4)).toHaveText('0');
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(32);
});

test('mastermind resizes each grid and keeps independent clues within its own region', async ({ page, isMobile }) => {
  const { key, mark, markOn } = await playCellBoard(page, 'mastermind', 4, isMobile, 1, 8);
  await key('Editor');
  const field = page.getByRole('textbox', { name: 'Shaded runs around this cell' });
  await mark(5);
  await expect(field).toHaveValue('4');
  await mark(1);
  await expect(field).toHaveValue('');
  await field.fill('2');
  await key('Apply clue Shaded runs around this cell');
  await key('Grid Settings');
  const size = page.getByRole('combobox', { name: 'Size', exact: true });
  await expect(size.locator('option')).toHaveText(['Two 4 × 4 grids', 'Two 6 × 6 grids', 'Two 7 × 7 grids']);
  await size.selectOption('7x14');
  await key('Apply');
  await expect(page.locator('.topology-grid-lines line[stroke-width="3"]')).toHaveCount(7);
  const enlarged = markOn(7, 14);
  await enlarged(1);
  await expect(field).toHaveValue('2');
  await enlarged(8);
  await expect(field).toHaveValue('4');
  await key('Undo');
  await expect(page.locator('.topology-grid-lines line[stroke-width="3"]')).toHaveCount(4);
});
