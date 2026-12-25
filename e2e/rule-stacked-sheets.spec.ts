import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

test('kitkat checks all four views and preserves the position hint in a saved board', async ({ page, isMobile }) => {
  const { mark, key, verify, paint } = await playCellBoard(page, 'kitkat', 8, isMobile, 58);
  await expect(page.locator('.rule-sheet-thumb')).toHaveCount(4);
  await expect(page.locator('b[data-hole]')).toHaveCount(12);
  await expect(page.locator('.rule-rank-summary')).toHaveText('A is number 2 from the top');
  await key('Black');
  for (const slot of [1, 2, 4, 6, 8, 10, 12, 14, 16, 17, 18, 20, 22, 24, 26, 28, 29, 30,
    32, 33, 34, 35, 36, 37, 38, 42, 44, 46, 48, 49, 50, 53, 54, 58, 61]) await mark(slot);
  await expect(paint).toHaveCount(35);
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  await expect(paint).toHaveCount(35);
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const file = JSON.parse((await readFile(await download.path())).toString('utf8'));
  const problem = file.board.state.problem;
  const entries = problem.ruleParameters.sheets;
  expect(entries.map((s: { rank?: number }) => s.rank)).toEqual([2, undefined, undefined, undefined]);
  expect(entries[0].holes).toContainEqual([0, 0]);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const load = () => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: Buffer.from(JSON.stringify(file)), name: 'diagram.json', mimeType: 'application/json',
  });
  entries[3].rank = 2;
  await load();
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
  delete entries[3].rank;
  await load();
  await verify('correct');
});

test('kitkat edits a sheet and an optional position independently of numbers and shades', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'kitkat', 8, isMobile, 58);
  await key('Editor');
  const editor = page.locator('.rule-sheet-editor');
  const rank = editor.getByRole('combobox', { name: 'Position from the top' });
  const pick = (n: number) => editor.locator('.rule-diagram button').nth(n).click();
  const sheet = (name: string) => editor.getByRole('button', { name, exact: true }).click();
  await expect(rank).toHaveValue('2');
  await sheet('B');
  await expect(rank.locator('option[value="2"]')).toHaveJSProperty('disabled', true);
  await rank.selectOption('1');
  await expect(rank).toHaveValue('1');
  await key('Undo');
  await expect(rank).toHaveValue('');
  await sheet('A');
  await rank.selectOption('');
  await sheet('D');
  await rank.selectOption('2');
  await key('Undo');
  await key('Undo');
  await sheet('A');
  await expect(rank).toHaveValue('2');
  await pick(1);
  await expect(editor.getByRole('textbox')).toHaveValue('22');
  await expect(editor.getByRole('button', { name: 'Make a hole' })).toBeDisabled();
  await pick(0);
  await expect(editor.getByRole('textbox')).toHaveCount(0);
  await key('Close hole');
  await expect(editor.locator('b[data-hole]')).toHaveCount(2);
  await editor.getByRole('textbox').fill('0');
  await key('Apply');
  await expect(editor.getByRole('button', { name: 'Make a hole' })).toBeDisabled();
  await key('Undo');
  await key('Make a hole');
  await expect(editor.locator('b[data-hole]')).toHaveCount(3);
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(35);
});

test('kitkat opens both sizes and reads the position on a magnified diagram', async ({ page, isMobile }) => {
  await playCellBoard(page, 'kitkat', 8, isMobile);
  await expect(page.locator('.rule-rank-summary')).toHaveCount(0);
  await expect(page.locator('.rule-sheet-thumb b')).toHaveCount(64);
  const { key } = await playCellBoard(page, 'kitkat', 10, isMobile, 100);
  await expect(page.locator('.rule-sheet-thumb b')).toHaveCount(100);
  await expect(page.locator('b[data-hole]')).toHaveCount(20);
  await page.getByRole('button', { name: 'Enlarge diagram C is number 1 from the top' }).click();
  const dialog = page.locator('.rule-sheet-large[open]');
  await expect(dialog.getByText('C is number 1 from the top')).toBeVisible();
  await expect(dialog.locator('b[data-hole]')).toHaveCount(5);
  await dialog.getByRole('button', { name: 'A', exact: true }).click();
  await expect(dialog.getByText('C is number 1 from the top')).toHaveCount(0);
  await key('Close');
  await key('Editor');
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('.solver-layer rect,.solver-layer polygon')).toHaveCount(30);
});
