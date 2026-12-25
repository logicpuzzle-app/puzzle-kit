import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

const clues = (page: Page) => page.locator('.number-layer-problem g[aria-label]');

test('a quadrant puzzle reads across boundaries and restores a saved solution', async ({ page, isMobile }) => {
  const { mark, key, verify, paint } = await playCellBoard(page, 'combined', 6, isMobile);
  await expect(clues(page)).toHaveCount(10);
  await expect(clues(page).filter({ hasText: '×4' })).toHaveCount(1);
  await key('Black');
  for (const slot of [1, 3, 20, 35]) await mark(slot);
  await expect(paint).toHaveCount(0);
  for (const slot of [6, 8, 9, 10, 12, 16, 17, 18, 19, 21, 22, 25, 26, 27, 32]) await mark(slot);
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const doc = JSON.parse((await readFile(await download.path())).toString('utf8'));
  const problem = doc.board.state.problem;
  const numbers = Object.values<{ value: string }>(problem.numbers);
  const sum = numbers.find(n => n.value === '+2')!;
  expect(sum).toBeTruthy();
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const load = () => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: Buffer.from(JSON.stringify(doc)), name: 'quadrants.json', mimeType: 'application/json',
  });
  const before = sum.value;
  sum.value = 'A';
  await load();
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  sum.value = before;
  await load();
  await expect(clues(page)).toHaveCount(10);
  await verify('correct');
});

test('the selected cell changes the allowed input, even on an empty cell', async ({ page, isMobile }) => {
  const { key, mark } = await playCellBoard(page, 'combined', 6, isMobile);
  await key('Editor');
  for (const [slot, label, invalid, value, stored] of [
    [0, 'Upper left · arithmetic', 'O', 'x3', '×3'],
    [4, 'Upper right · off by one', '0', '12', '1,2'],
    [24, 'Lower left · white runs', '9', '０', '0'],
    [34, 'Lower right · letters', '2', 'pc', 'P,C'],
  ] as const) {
    await mark(slot);
    const input = page.getByRole('textbox', { name: label, exact: true });
    const apply = () => key('Apply clue ' + label);
    await expect(input).toHaveValue('');
    await input.fill(invalid);
    await apply();
    await expect(page.getByText('Check the format', { exact: false })).toBeVisible();
    await expect(clues(page)).toHaveCount(10);
    await input.fill(value);
    await apply();
    await expect(clues(page)).toHaveCount(11);
    await expect(page.locator('.number-layer-problem g[aria-label="' + stored + '"]')).toHaveCount(1);
    await key('Delete ' + label);
    await expect(clues(page)).toHaveCount(10);
  }
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
});

test('editing a cipher clue respects the selection and undo restores the original', async ({ page, isMobile }) => {
  const { mark, key } = await playCellBoard(page, 'combined', 6, isMobile, 98);
  await key('Editor');
  await mark(21);
  const entry = page.locator('[data-quadrant="LOGIC"]');
  const input = entry.getByRole('textbox');
  await expect(input).toHaveValue('P');
  await input.selectText();
  await entry.getByRole('button', { name: 'C', exact: true }).click();
  await expect(input).toHaveValue('C');
  await key('Apply clue Lower right · letters');
  await expect(page.locator('.number-layer-problem g[aria-label="C"]')).toHaveCount(1);
  await key('Undo');
  await expect(input).toHaveValue('P');
  await key('Redo');
  await expect(input).toHaveValue('C');
});
