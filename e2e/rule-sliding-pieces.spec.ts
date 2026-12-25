import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

test('broken checks a complete tiling and reopens an answer with a different order of pieces', async ({ page, isMobile }) => {
  const { mark, key, verify } = await playCellBoard(page, 'broken', 4, isMobile);
  const figures = page.locator('.rule-sheets [role="img"]');
  await expect(figures).toHaveCount(4);
  for (const [i, pattern] of ['-5-#-#', '-#3--#-#', '#-#--1', '3--#'].entries()) {
    const cells = figures.nth(i).locator('b');
    const values = await cells.evaluateAll(items => items.map(item =>
      item.dataset.outside ? '#' : item.textContent || '-').join(''));
    expect(values).toBe(pattern);
  }
  await key('Black');
  for (const slot of [0, 1, 3, 5, 6, 7, 10]) await mark(slot);
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const doc = JSON.parse((await readFile(await download.path())).toString('utf8'));
  const pieces = doc.board.state.problem.ruleParameters.sheets;
  expect(pieces[0].mask).toEqual([[true, true, true], [false, true, false]]);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const load = () => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: Buffer.from(JSON.stringify(doc)), name: 'pieces.json', mimeType: 'application/json',
  });
  pieces[0].mask[0][1] = false;
  await load();
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
  pieces[0].mask[0][1] = true;
  pieces.reverse();
  await load();
  await verify('correct');
});

test('broken resizes a piece, changes its shape and protects its clues', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'broken', 4, isMobile);
  await key('Editor');
  const editor = page.locator('.rule-sheet-editor');
  const cells = editor.locator('.rule-diagram button');
  const width = editor.getByRole('combobox', { name: 'Piece width' });
  await expect(width).toHaveValue('3');
  await expect(width.locator('option[value="1"]')).toHaveJSProperty('disabled', true);
  await expect(page.locator('.rule-piece-count')).toContainText('16 cells');
  await cells.nth(1).click();
  await expect(editor.getByRole('button', { name: 'Exclude cell' })).toBeDisabled();
  await cells.nth(3).click();
  await expect(editor.getByRole('textbox')).toHaveCount(0);
  await editor.getByRole('button', { name: 'Include cell' }).click();
  await expect(page.locator('.rule-piece-count')).toContainText('17 cells');
  await editor.getByRole('textbox').fill('0');
  await editor.getByRole('button', { name: 'Apply' }).click();
  await expect(cells.nth(3)).toHaveText('0');
  await width.selectOption('4');
  await expect(cells).toHaveCount(8);
  await expect(cells.nth(4)).toHaveText('0');
  await cells.last().click();
  await key('Undo');
  await expect(cells).toHaveCount(6);
  await expect(cells.nth(3)).toHaveText('0');
  await key('Undo');
  await key('Undo');
  await expect(page.locator('.rule-piece-count')).toContainText('16 cells');
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(7);
});

test('broken opens both a single square and a six by five frame', async ({ page, isMobile }) => {
  const { key, verify } = await playCellBoard(page, 'broken', 6, isMobile, 51);
  await page.getByRole('button', { name: 'Enlarge diagram D' }).click();
  const detail = page.getByRole('dialog', { name: 'Enlarged diagram' });
  await expect(detail.getByRole('img').locator('b')).toHaveCount(30);
  await expect(detail.locator('[data-outside]')).toHaveCount(14);
  await detail.getByRole('button', { name: 'B', exact: true }).click();
  await expect(detail.getByRole('img').locator('b')).toHaveCount(1);
  await detail.getByRole('button', { name: 'Close' }).click();
  await verify('possible');
  await key('Editor');
  const editor = page.locator('.rule-sheet-editor');
  await editor.getByRole('button', { name: 'B', exact: true }).click();
  await expect(editor.getByRole('button', { name: 'Exclude cell' })).toBeDisabled();
});

test('broken accepts the same answer when several placements work', async ({ page, isMobile }) => {
  const { key, verify, mark } = await playCellBoard(page, 'broken', 4, isMobile, 2);
  await key('Black');
  for (const slot of [0, 1, 2, 5, 9, 12, 13, 14]) await mark(slot);
  await verify('correct');
});
