import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

const blocks = '.topology-grid-lines line[stroke-width="3"]';
const diagrams = '[data-board-list="dotPatterns"] [data-piece]';

test('braille checks repeated letters and does not require every pattern to occur', async ({ page, isMobile }) => {
  const { mark, key, verify } = await playCellBoard(page, 'braille', 6, isMobile, 1, 4);
  await expect(page.locator(diagrams)).toHaveText(['C', 'D', 'L', 'M', 'O', 'R', 'W']);
  await expect(page.locator(diagrams + ' svg rect')).toHaveCount(42);
  await expect(page.locator(diagrams + '[data-piece="W"] svg')).toHaveAccessibleName(/2, 4, 5, 6/);
  await expect(page.locator(blocks)).toHaveCount(10);
  await key('Black');
  for (const slot of [0, 1, 3, 5, 6, 7, 11, 12, 13, 14, 15, 17]) await mark(slot);
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const doc = JSON.parse((await readFile(await download.path())).toString('utf8'));
  expect(doc.board.grid).toMatchObject({ rows: 6, cols: 4, gridStyle: 'sudoku', blockRows: 3, blockCols: 2 });
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const load = () => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: Buffer.from(JSON.stringify(doc)), name: 'blocks.json', mimeType: 'application/json',
  });
  doc.board.grid.blockCols = 4;
  await load();
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  doc.board.grid.blockCols = 2;
  doc.board.state.problem.ruleParameters.list = ['C', 'D', 'W'];
  await load();
  await verify('correct');
  await expect(page.locator(diagrams)).toHaveCount(3);
});

test('braille edits a list of distinct names and adds a pattern from the palette', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'braille', 6, isMobile, 1, 4);
  await key('Editor');
  const list = page.getByRole('textbox', { name: 'Braille letters' });
  const form = page.locator('form[data-board-list]');
  await expect(list).toHaveValue('C, D, L, M, O, R, W');
  await list.fill('D,ｄ');
  await key('Apply list');
  await expect(form.getByRole('alert')).toBeVisible();
  await list.fill('ｃ、ｄ');
  await form.locator('summary').click();
  await expect(form.locator('details button')).toHaveCount(26);
  await expect(form.locator('details button').filter({ hasText: /^D$/ })).toBeDisabled();
  await form.locator('details button').filter({ hasText: /^W$/ }).click();
  await form.locator('summary').click();
  await key('Apply list');
  await expect(list).toHaveValue('C, D, W');
  await key('Undo');
  await expect(list).toHaveValue('C, D, L, M, O, R, W');
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(12);
});

test('braille resizes the board while keeping three rows and two columns per block', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'braille', 6, isMobile, 67);
  await key('Editor');
  const lines = page.locator(blocks);
  await expect(lines).toHaveCount(18);
  await key('Grid Settings');
  const size = page.getByRole('combobox', { name: 'Size', exact: true });
  await expect(size.locator('option')).toHaveText(['6 × 4', '6 × 6', '9 × 8']);
  await size.selectOption('9x8');
  await expect(page.getByText('Each region is 3 rows high and 2 columns wide.')).toBeVisible();
  await key('Apply');
  await expect(lines).toHaveCount(43);
  await expect(page.locator(diagrams)).toHaveCount(7);
  await key('Undo');
  await expect(lines).toHaveCount(18);
});
