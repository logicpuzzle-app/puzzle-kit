import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

test('pentopool covers both sides and reserves unnumbered gray cells', async ({ page, isMobile }) => {
  const { mark, key, verify, paint } = await playCellBoard(page, 'pentopool', 5, isMobile, 1, 10);
  const diagrams = page.locator('[data-board-list] [data-piece]');
  await expect(diagrams).toHaveText(['T', 'F', 'U', 'P']);
  await expect(diagrams.locator('rect')).toHaveCount(20);
  await expect(page.locator('.rule-board-tools')).toContainText('equal numbers on both grids');
  await expect(page.locator('.ring-hints > g[aria-label]')).toHaveCount(8);
  await expect(page.locator('.surface-layer-problem [fill="#d4d4d4"]')).toHaveCount(11);
  await key('Black');
  for (const slot of [17, 19, 45, 27, 0]) await mark(slot);
  await expect(paint).toHaveCount(0);
  await verify('possible');
  for (const slot of [4, 10, 14, 15, 20, 21, 22, 23, 24, 25, 30, 32, 35, 36, 39, 46, 47, 48, 49]) await mark(slot);
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  await verify('correct');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await download.path());
  const doc = JSON.parse(buffer.toString('utf8'));
  const list = doc.board.state.problem.ruleParameters.list;
  expect(list).toEqual(['T', 'F', 'U', 'P']);
  list.pop();
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const open = (data: Buffer) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: data, name: 'white.json', mimeType: 'application/json',
  });
  await open(Buffer.from(JSON.stringify(doc)));
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
  await open(buffer);
  await verify('correct');
});

test('pentopool shows twelve available shapes and commits complete pairs in the editor', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'pentopool', 5, isMobile, 1, 10);
  await key('Editor');
  const field = page.getByRole('textbox', { name: 'Piece list', exact: true });
  const details = page.locator('form[data-board-list] details');
  await expect(field).toHaveValue('T, F, U, P');
  await field.fill('');
  await details.locator('summary').click();
  await expect(details.locator('button')).toHaveCount(12);
  await expect(details.locator('rect')).toHaveCount(60);
  const add = (name: string) => details.getByRole('button', { name, exact: true }).click();
  await add('P');
  await key('Apply list');
  await expect(page.getByRole('alert')).toContainText('even number');
  for (const label of ['U', 'F', 'T']) await add(label);
  await key('Apply list');
  await expect(field).toHaveValue('P, U, F, T');
  await key('Player');
  await expect(page.locator('[data-piece-stock] [data-piece]')).toHaveText(['P', 'U', 'F', 'T']);
  await key('Editor');
  await key('Undo');
  await expect(field).toHaveValue('T, F, U, P');
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(19);
});

test('pentopool keeps a gray cell on the right after a resize and restores both clue layers', async ({ page, isMobile }) => {
  const { key, markOn } = await playCellBoard(page, 'pentopool', 5, isMobile, 1, 10);
  await key('Editor');
  const gray = page.locator('.surface-layer-problem [fill="#d4d4d4"]');
  const numbers = page.locator('.ring-hints > g[aria-label]');
  await key('Grid Settings');
  const size = page.getByRole('combobox', { name: 'Size', exact: true });
  await expect(size.locator('option')).toHaveText(['Two 5 × 5 grids', 'Two 7 × 7 grids', 'Two 9 × 9 grids']);
  await size.selectOption({ label: 'Two 9 × 9 grids' });
  await key('Apply');
  await expect(page.locator('.topology-grid-lines line[stroke-width="3"]')).toHaveCount(9);
  const enlarged = markOn(9, 18);
  await key('Gray cells without pieces');
  await enlarged(29);
  await expect(gray).toHaveCount(10);
  await expect(numbers).toHaveCount(8);
  await enlarged(12);
  await expect(gray).toHaveCount(9);
  await expect(numbers).toHaveCount(7);
  await key('Undo');
  await key('Undo');
  await expect(gray).toHaveCount(11);
  await expect(numbers).toHaveCount(8);
});
