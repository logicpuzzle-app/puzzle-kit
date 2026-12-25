import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

test('hamle allows a black cell at the source and preserves the starting numbers on reload', async ({ page, isMobile }) => {
  const { mark, key, verify, paint } = await playCellBoard(page, 'hamle', 6, isMobile);
  const diagram = page.locator('.rule-sheets [role="img"]');
  await expect(diagram).toHaveCount(1);
  await expect(diagram.locator('b').nth(12)).toHaveText('22');
  await expect(page.locator('.rule-board-tools')).toContainText('land together');
  await key('Black');
  await mark(12);
  await expect(paint).toHaveCount(1);
  await verify('possible');
  for (const slot of [0, 3, 6, 8, 9, 10, 16, 18, 19, 20, 21, 22, 28, 30, 31, 32, 33, 34, 35]) await mark(slot);
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  await verify('correct');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await download.path());
  const doc = JSON.parse(buffer.toString('utf8'));
  const sheets = doc.board.state.problem.ruleParameters.sheets;
  expect(sheets).toHaveLength(1);
  sheets[0].clues[0][2] = '8';
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const load = (data: Buffer) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: data, name: 'starts.json', mimeType: 'application/json',
  });
  await load(Buffer.from(JSON.stringify(doc)));
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
  await load(buffer);
  await expect(diagram.locator('b').nth(12)).toHaveText('22');
  await verify('correct');
});

test('hamle edits independent distances and rejects numbers with no landing site', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'hamle', 6, isMobile);
  await key('Editor');
  const editor = page.locator('.rule-sheet-editor');
  const field = editor.locator('.rule-diagram button').nth(14);
  await field.click();
  const input = editor.getByRole('textbox');
  const submit = editor.getByRole('button', { name: 'Apply' });
  await expect(input).toHaveValue('3');
  for (const s of ['4', '0', '13?']) {
    await input.fill(s);
    await submit.click();
    await expect(editor.getByRole('alert')).toContainText('destination');
    await expect(field).toHaveText('3');
  }
  await input.fill('2222');
  await submit.click();
  await expect(field).toHaveText('2222');
  await key('Undo');
  await expect(field).toHaveText('3');
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.rule-sheets [role="img"]')).toHaveCount(1);
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(20);
});

test('hamle opens a large starting diagram with four independent distances in one cell', async ({ page, isMobile }) => {
  const { verify, key } = await playCellBoard(page, 'hamle', 10, isMobile, 95);
  await page.locator('.rule-sheet-thumb').click();
  const modal = page.getByRole('dialog', { name: 'Enlarged diagram' });
  await expect(modal.getByRole('img').locator('b').nth(81)).toHaveText('2222');
  await modal.getByRole('button', { name: 'Close' }).click();
  await verify('possible');
  await page.setViewportSize({ width: 390, height: 855 });
  await key('Editor');
  const input = page.locator('.rule-sheet-editor').getByRole('textbox');
  await expect(input).toBeInViewport({ ratio: 0.99 });
  await expect.poll(() => input.evaluate(el =>
    el.getBoundingClientRect().left >= document.querySelector('.rule-sheet-editor .rule-diagram')!.getBoundingClientRect().right,
  )).toBe(true);
});

test('hamle explains why a destination would disappear on resize', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'hamle', 6, isMobile);
  await key('Editor');
  const dialog = page.getByRole('heading', { name: 'Grid Settings', exact: true }).locator('..');
  const size = dialog.getByRole('combobox', { name: 'Size' });
  const resize = dialog.getByRole('button', { name: 'Apply' });
  await key('Grid Settings');
  await size.selectOption('10');
  await resize.click();
  const editor = page.locator('.rule-sheet-editor');
  const cell = editor.locator('.rule-diagram button').nth(14);
  await cell.click();
  await editor.getByRole('textbox').fill('8');
  await editor.getByRole('button', { name: 'Apply' }).click();
  await expect(cell).toHaveText('8');
  await key('Grid Settings');
  await size.selectOption('8');
  await expect(resize).toBeDisabled();
  await expect(dialog.getByRole('alert')).toContainText('lose its last destination');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(editor.locator('.rule-diagram button')).toHaveCount(100);
  await expect(cell).toHaveText('8');
});

test('hamle keeps the board and the large diagram usable while reading the rules', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 393, height: 780 });
  await playCellBoard(page, 'hamle', 10, isMobile, 95);
  await page.locator('.manual-review summary').click();
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  const largeEnough = async () => (await grid.boundingBox())?.width ?? 0;
  await expect.poll(largeEnough).toBeGreaterThan(115);
  const thumb = page.locator('.rule-sheet-thumb');
  await expect(thumb).toBeVisible();
  await page.setViewportSize({ width: 320, height: 480 });
  await expect.poll(largeEnough).toBeGreaterThan(60);
  await thumb.scrollIntoViewIfNeeded();
  await expect.poll(() => thumb.evaluate(button => {
    const b = button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
  })).toBe(true);
  await thumb.click();
  await expect(page.getByRole('dialog', { name: 'Enlarged diagram' })).toBeVisible();
});
