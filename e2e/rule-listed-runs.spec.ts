import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

requireRulePack('tapa');

const gray = (p: Page) => p.locator('.surface-layer-problem [fill="#d4d4d4"]');
const groups = (p: Page) => p.locator('[data-hint-counts] [data-hint]');
const field = (p: Page) => p.getByRole('textbox', { name: 'Clue list', exact: true });

test('only cells from the mask can be shaded and a forged file cannot add a black answer elsewhere', async ({ page, isMobile }) => {
  const { key, mark, paint, verify } = await playCellBoard(page, 'erasing', 4, isMobile, 1);
  await expect(gray(page)).toHaveCount(10);
  await expect(groups(page)).toHaveText(['0 × 1', '3 × 3', '5 × 1']);
  await verify('possible');
  await verify('incorrect');
  await key('Black');
  await mark(2);
  await expect(paint).toHaveCount(0);
  await mark(4);
  await verify('conflict');
  await key('Undo');
  for (const i of [0, 1, 3, 5, 6, 7, 10]) await mark(i);
  await verify('correct');
  const [download] = await Promise.all([page.waitForEvent('download'), key('Save with rules')]);
  const buffer = await readFile(await download.path());
  const doc = JSON.parse(buffer.toString('utf8'));
  doc.board.state.problem.surfaces = {};
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  const open = (data: Buffer) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    buffer: data, name: 'mask.json', mimeType: 'application/json',
  });
  await open(Buffer.from(JSON.stringify(doc)));
  await expect(page.getByText(/Cannot open this board/)).toBeVisible();
  await expect(page.locator('#puzzle-canvas')).toHaveCount(0);
  await open(buffer);
  await expect(gray(page)).toHaveCount(10);
  await expect(paint).toHaveCount(7);
  await expect(groups(page)).toHaveText(['0 × 1', '3 × 3', '5 × 1']);
  await verify('correct');
});

test('editing the mask and the obscured answer is one undoable change', async ({ page, isMobile }) => {
  const { key, mark, paint } = await playCellBoard(page, 'erasing', 4, isMobile, 1);
  await key('Black');
  await mark(1);
  await expect(paint).toHaveCount(1);
  await key('Editor');
  await expect(page.getByRole('button', { name: 'Cells in the mask', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await mark(1);
  await expect(gray(page)).toHaveCount(9);
  await key('Player');
  await expect(paint).toHaveCount(0);
  await key('Editor');
  await key('Undo');
  await expect(gray(page)).toHaveCount(10);
  await key('Player');
  await expect(paint).toHaveCount(1);
  await key('Editor');
  await mark(2);
  await expect(gray(page)).toHaveCount(11);
  await key('Player');
  await key('Black');
  await mark(2);
  await expect(paint).toHaveCount(2);
});

test('one clue may contain several digits and counts retain repeated clues even across line breaks', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'erasing', 4, isMobile, 26);
  await expect(groups(page)).toHaveText(['1·3 × 1', '2 × 2', '7 × 1']);
  await key('Editor');
  const form = page.locator('form[data-board-list]');
  await expect(form).toHaveCount(1);
  await expect(form).not.toContainText('ruleDb.');
  await field(page).fill('1, 4, 44');
  await key('Apply list');
  await expect(field(page)).toHaveAttribute('aria-invalid', 'true');
  await field(page).fill('３１、１３、１、０、０、２、３');
  await expect(groups(page)).toHaveText(['1·3 × 2', '1 × 1', '0 × 2', '2 × 1', '3 × 1']);
  await key('Apply list');
  await expect(field(page)).toHaveValue('13, 13, 1, 0, 0, 2, 3');
  await key('Player');
  await expect(groups(page)).toHaveText(['1·3 × 2', '1 × 1', '0 × 2', '2 × 1', '3 × 1']);
  await key('Editor');
  await key('Undo');
  await expect(field(page)).toHaveValue('13, 2, 2, 7');
});

test('the 32 zero clues fit at short heights and prevent shrinking to a grid with only 16 cells', async ({ page, isMobile }) => {
  const { key } = await playCellBoard(page, 'erasing', 6, isMobile, 60);
  await expect(groups(page)).toHaveText(['0 × 32']);
  await key('Editor');
  await key('Grid Settings');
  await page.getByRole('combobox', { name: 'Size', exact: true }).selectOption('4');
  await expect(page.getByRole('button', { name: 'Apply', exact: true })).toBeDisabled();
  await key('Cancel');
  await page.setViewportSize({ width: 568, height: 320 });
  await key('Solve');
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(groups(page)).toHaveText(['0 × 32']);
  await expect(groups(page)).toBeInViewport({ ratio: 1 });
});
