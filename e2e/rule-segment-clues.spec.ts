import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

const clues = (page: Page) => page.locator('.number-layer-problem [data-segment-clue]');

test('digital shows each visible stroke and restores a saved solution', async ({ page, isMobile }) => {
  const { mark, key, verify, paint } = await playCellBoard(page, 'digital', 5, isMobile);
  await expect(clues(page)).toHaveCount(6);
  await expect(page.locator('[data-board-list="segmentMasks"] [data-digit-strokes]')).toHaveCount(9);
  await expect(clues(page).locator('[data-stroke]')).toHaveCount(14);
  await key('Black');
  await mark(0);
  await expect(paint).toHaveCount(0);
  for (const slot of [1, 2, 3, 4, 5, 7, 9, 10, 11, 12, 14, 17, 18]) await mark(slot);
  await verify('correct');
  await key('Undo');
  await verify('incorrect');
  await key('Redo');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const doc = JSON.parse((await readFile(await download.path())).toString('utf8'));
  const problem = doc.board.state.problem;
  const numbers = Object.values<{ value: string }>(problem.numbers);
  expect(numbers.filter(n => n.value === '2,2')).toHaveLength(2);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const load = () => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: Buffer.from(JSON.stringify(doc)), name: 'strokes.json', mimeType: 'application/json',
  });
  const before = numbers[0].value;
  numbers[0].value = '128';
  await load();
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  numbers[0].value = before;
  await load();
  await expect(clues(page)).toHaveCount(6);
  await verify('correct');
});

test('digital edits just one occurrence of a repeated shape and undoes a replacement', async ({ page, isMobile }) => {
  const { mark, key } = await playCellBoard(page, 'digital', 5, isMobile);
  await key('Editor');
  await mark(0);
  const repeated = page.locator('[data-segment-clue="2,2"]');
  await expect(repeated).toHaveCount(2);
  await key('Digit 2');
  await key('Lower right stroke');
  await key('Apply clue');
  await expect(page.locator('[data-segment-clue="2,6"]')).toHaveCount(1);
  await expect(repeated).toHaveCount(1);
  await key('Undo');
  await expect(repeated).toHaveCount(2);
  await mark(6);
  await key('Use 0');
  await key('Middle stroke');
  await key('Add digit');
  await key('Use 4');
  await key('Drop digit');
  await key('Apply clue');
  await expect(page.locator('[data-segment-clue="127"]')).toHaveCount(1);
  await key('Erase clue');
  await expect(clues(page)).toHaveCount(6);
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('[data-board-list="segmentMasks"] [data-digit-strokes]')).toHaveCount(9);
});

test('digital keeps four distinct digit positions when the shapes are identical', async ({ page, isMobile }) => {
  const { key, mark } = await playCellBoard(page, 'digital', 8, isMobile, 81);
  const four = page.locator('[data-segment-clue="6,6,6,6"]');
  await expect(four.locator('[data-digit-strokes]')).toHaveCount(4);
  await key('Editor');
  await mark(26);
  await expect(page.getByRole('button', { name: 'Add digit' })).toBeDisabled();
  await key('Digit 3');
  await key('Top stroke');
  await key('Apply clue');
  await expect(page.locator('[data-segment-clue="6,6,7,6"]')).toHaveCount(1);
  await key('Undo');
  await expect(four.locator('[data-stroke]')).toHaveCount(8);
});
