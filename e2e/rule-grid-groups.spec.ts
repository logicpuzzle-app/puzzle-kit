import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

const solution = [1, 4, 6, 9, 12, 14, 20, 21, 22, 23, 28, 35, 43, 61, 62, 63];

test('the four grids use their own clue neighborhoods and one black per relative position', async ({ page, isMobile }) => {
  const { key, mark, paint, verify } = await playCellBoard(page, '4x4', 8, isMobile);
  await expect(page.locator('.rule-board-tools')).toContainText('a separate grid');
  await expect(page.locator('.topology-grid-lines line[stroke-width="3"]')).toHaveCount(16);
  await expect(page.locator('.ring-hints > g[aria-label]')).toHaveCount(6);
  await verify('possible');
  await key('Black');
  await mark(7);
  await expect(paint).toHaveCount(0);
  await mark(1);
  await verify('possible');
  await mark(5);
  await verify('conflict');
  await key('Undo');
  await verify('possible');
  for (const i of solution.slice(1)) await mark(i);
  await expect(paint).toHaveCount(16);
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  await verify('correct');
});

test('answer and cell references survive reopening, but a moved separator is rejected', async ({ page, isMobile }) => {
  const { key, mark, paint, verify } = await playCellBoard(page, '4x4', 8, isMobile);
  for (const i of [4, 35, 62]) await mark(i);
  await verify('possible');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await download.path());
  const doc = JSON.parse(buffer.toString('utf8'));
  expect(doc.board.grid).toMatchObject({ rows: 8, cols: 8, gridStyle: 'sudoku', blockRows: 4, blockCols: 4 });
  doc.board.grid.blockCols = 2;
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const open = (data: Buffer) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: data, name: 'grids.json', mimeType: 'application/json',
  });
  await open(Buffer.from(JSON.stringify(doc)));
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
  await open(buffer);
  await expect(paint).toHaveCount(3);
  await verify('possible');
});

test('editing one grid does not change a corresponding clue in another grid', async ({ page, isMobile }) => {
  const { key, mark } = await playCellBoard(page, '4x4', 8, isMobile, 60);
  await key('Editor');
  const hints = page.locator('.ring-hints > g[aria-label]');
  const initial = await hints.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
  const field = page.getByRole('textbox', { name: 'Shaded runs around this cell' });
  await mark(13);
  await expect(field).toHaveValue('1,1');
  await field.fill('2,1');
  await key('Apply clue Shaded runs around this cell');
  await expect(page.locator('.ring-hints > g[aria-label="2,1"]')).toHaveCount(1);
  await mark(9);
  await expect(field).toHaveValue('');
  await mark(13);
  await expect(field).toHaveValue('2,1');
  await key('Undo');
  await expect.poll(() => hints.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')))).toEqual(initial);
});

test('links distinguish the separate walls, the one-per-position rule and the clue tool', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, '4x4', 8, isMobile);
  await key('Back to rules');
  const lines = page.locator('.rule-lines li button');
  const predicates = page.locator('[data-source="program"] button');
  const layout = predicates.filter({ hasText: 'four-grids' });
  const placement = predicates.filter({ hasText: 'four-boards' });
  const hints = page.locator('[data-source="kit"] [data-tool="ring-runs"]');
  await lines.nth(1).click();
  await expect(layout).toHaveClass(/is-linked/);
  await expect(placement).toHaveClass(/is-linked/);
  await expect(hints).not.toHaveClass(/is-linked/);
  await lines.nth(2).click();
  await expect(hints).toHaveClass(/is-linked/);
  await expect(placement).not.toHaveClass(/is-linked/);
  await lines.last().click();
  await expect(placement).toHaveClass(/is-linked/);
  await expect(hints).not.toHaveClass(/is-linked/);
});
