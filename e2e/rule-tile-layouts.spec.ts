import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

test('mosaic checks an arrangement across seams and loads its answer with the tiles in reverse order', async ({ page, isMobile }) => {
  const { mark, key, verify } = await playCellBoard(page, 'mosaic', 4, isMobile);
  const figures = page.locator('.rule-sheets [role="img"]');
  await expect(figures).toHaveCount(4);
  for (const [i, pattern] of ['##-#', '0--0', '1--0', '-#--'].entries()) {
    const cells = figures.nth(i).locator('b');
    const actual = await cells.evaluateAll(items => items.map(item =>
      item.dataset.ink ? '#' : item.textContent || '-').join(''));
    expect(actual).toBe(pattern);
  }
  await expect(figures.first().locator('i').first()).toHaveCSS('background-color', 'rgb(23, 34, 53)');
  await key('Black');
  for (const slot of [1, 2, 3, 7]) await mark(slot);
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const file = JSON.parse((await readFile(await download.path())).toString('utf8'));
  const tiles = file.board.state.problem.ruleParameters.sheets;
  expect(tiles[0].black).toEqual([[0, 0], [0, 1], [1, 1]]);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const load = () => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: Buffer.from(JSON.stringify(file)), name: 'tiles.json', mimeType: 'application/json',
  });
  tiles[1].black.push([0, 0]);
  await load();
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
  tiles[1].black = [];
  tiles.reverse();
  await load();
  await verify('correct');
});

test('mosaic edits tile ink separately from clues and solution marks', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'mosaic', 4, isMobile);
  await key('Editor');
  const editor = page.locator('.rule-sheet-editor');
  const input = editor.getByRole('textbox');
  const cells = editor.locator('.rule-diagram button');
  const swatch = (name: string) => editor.getByRole('button', { name, exact: true });
  await expect(input).toHaveCount(0);
  await swatch('Unshade cell').click();
  await input.fill('11');
  await swatch('Apply').click();
  await expect(swatch('Shade cell')).toBeDisabled();
  await expect(cells.first()).toHaveText('11');
  await key('Undo');
  await expect(cells.first()).toHaveText('');
  await key('Undo');
  await expect(input).toHaveCount(0);
  await expect(cells.first().locator('b')).toHaveAttribute('data-ink', 'true');
  await editor.getByRole('combobox').selectOption({ label: 'Tile 2' });
  await expect(swatch('Shade cell')).toBeDisabled();
  await expect(cells.first()).toHaveText('0');
  await cells.nth(2).click();
  await swatch('Shade cell').click();
  await expect(input).toHaveCount(0);
  await key('Undo');
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(4);
});

test('mosaic opens all sixteen tiles and switches the enlarged diagram', async ({ page, isMobile }) => {
  const { verify } = await playCellBoard(page, 'mosaic', 8, isMobile, 99);
  await expect(page.locator('.rule-sheet-thumb')).toHaveCount(16);
  await page.getByRole('button', { name: 'Enlarge diagram Tile 16', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Enlarged diagram' });
  await expect(dialog.locator('[data-ink]')).toHaveCount(3);
  await dialog.getByRole('combobox').selectOption({ label: 'Tile 1' });
  await expect(dialog.locator('[data-ink]')).toHaveCount(2);
  await expect(dialog.getByRole('img').locator('b').last()).toHaveText('13');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await verify('possible');
});

test('mosaic resizes the board and preserves the stock when a tile is still in use', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'mosaic', 4, isMobile);
  await key('Editor');
  const editor = page.locator('.rule-sheet-editor');
  const picker = editor.getByRole('combobox');
  const resize = async (n: number) => {
    await key('Grid Settings');
    const dialog = page.getByRole('heading', { name: 'Grid Settings', exact: true }).locator('..');
    await dialog.getByRole('combobox', { name: 'Size' }).selectOption(String(n));
    return dialog.getByRole('button', { name: 'Apply', exact: true });
  };
  await (await resize(6)).click();
  await expect(picker.locator('option')).toHaveCount(9);
  await picker.selectOption({ label: 'Tile 9' });
  await editor.getByRole('button', { name: 'Shade cell' }).click();
  await expect(await resize(4)).toBeDisabled();
  await expect(page.getByText(/A tile to be removed/)).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).last().click();
  await editor.getByRole('button', { name: 'Unshade cell' }).click();
  await (await resize(4)).click();
  await expect(picker.locator('option')).toHaveCount(4);
  await expect(picker).toHaveValue('Tile 1');
  await key('Undo');
  await expect(picker.locator('option')).toHaveCount(9);
  await key('Redo');
  await expect(picker.locator('option')).toHaveCount(4);
});
