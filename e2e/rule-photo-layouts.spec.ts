import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

test('phototapa matches four photos to the corners and saves the answer independently', async ({ page, isMobile }) => {
  const { mark, key, verify, paint } = await playCellBoard(page, 'phototapa', 4, isMobile);
  const diagrams = page.locator('.rule-sheets [role="img"]');
  await expect(diagrams).toHaveCount(4);
  for (const [i, digits] of ['4-44-4---', '----41-4-', '---4-44-4', '-41-4----'].entries()) {
    const cells = diagrams.nth(i).locator('i');
    await expect(cells).toHaveCount(9);
    const values = await cells.evaluateAll(items => items.map(item => [
      item.textContent || '-', getComputedStyle(item).backgroundColor,
    ]));
    expect(values).toEqual([...digits].map(c => [c, c === '-' ? 'rgb(255, 255, 255)' : 'rgb(203, 213, 225)']));
  }
  await key('Black');
  await mark(0);
  await expect(paint).toHaveCount(1);
  await verify('possible');
  for (const slot of [1, 2, 5, 9, 12, 13, 14]) await mark(slot);
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const original = await readFile(await download.path());
  const doc = JSON.parse(original.toString('utf8'));
  const sheets = doc.board.state.problem.ruleParameters.sheets;
  expect(sheets).toHaveLength(4);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const load = (buffer: Buffer) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer, name: 'photos.json', mimeType: 'application/json',
  });
  sheets.reverse();
  sheets[0].corner = 'nw';
  await load(Buffer.from(JSON.stringify(doc)));
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
  delete sheets[0].corner;
  await load(Buffer.from(JSON.stringify(doc)));
  await expect(diagrams.nth(0).locator('b').nth(2)).toHaveText('1');
  await verify('correct');
});

test('phototapa edits the grey cells and digits as one value', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'phototapa', 4, isMobile);
  await key('Editor');
  const editor = page.locator('.rule-sheet-editor');
  await editor.getByRole('button', { name: 'Photo 3', exact: true }).click();
  const cells = editor.locator('.rule-diagram button');
  await cells.nth(1).click();
  const input = editor.getByRole('textbox');
  const submit = editor.getByRole('button', { name: 'Apply' });
  await input.fill('55');
  await submit.click();
  await expect(editor.getByRole('alert')).toBeVisible();
  await input.fill('１１');
  await submit.click();
  await cells.nth(2).click();
  await expect(cells.nth(1)).toHaveText('11');
  await expect(cells.nth(1)).toHaveCSS('background-color', 'rgb(203, 213, 225)');
  await key('Undo');
  await expect(cells.nth(1)).toHaveText('');
  await expect(cells.nth(1)).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(8);
});

test('phototapa opens a four by four photo, including the zero and other empty cells', async ({ page, isMobile }) => {
  const { verify } = await playCellBoard(page, 'phototapa', 6, isMobile, 90);
  await page.getByRole('button', { name: 'Enlarge diagram Photo 1' }).click();
  const modal = page.getByRole('dialog', { name: 'Enlarged diagram' });
  const cells = modal.getByRole('img').locator('i');
  await expect(cells).toHaveCount(16);
  await expect(cells.nth(12)).toHaveText('0');
  await expect(cells.nth(12)).toHaveCSS('background-color', 'rgb(203, 213, 225)');
  await modal.getByRole('button', { name: 'Photo 2' }).click();
  await expect(cells.nth(12)).toHaveText('');
  await modal.getByRole('button', { name: 'Close' }).click();
  await verify('possible');
});
