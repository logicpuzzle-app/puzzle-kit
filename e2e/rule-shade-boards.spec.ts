import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { beads, boxes, colors, guides, paths, trees } from './fixtures/shade-boards';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('only printed circles can be filled, erased, restored and reopened', async ({ page }, info) => {
  const { cell, button, mode, verify } = await openBoardExample(page, info, beads, 'circle');
  const marks = page.locator('[data-point-mark=filled]');
  const rings = page.locator('[data-circle-shade=only]');
  await expect(rings).toHaveCount(2);
  await verify('possible');
  await cell(0, 1);
  await expect(marks).toHaveCount(0);
  await cell(0, 0);
  await expect(marks).toHaveCount(1);
  await verify('incorrect');
  await cell(1, 1);
  await verify('correct');
  await mode('Editor');
  await button('Circle').click();
  await cell(0, 0);
  await expect(rings).toHaveCount(1);
  await expect(marks).toHaveCount(1);
  await button('Undo').click();
  await expect(rings).toHaveCount(2);
  await mode('Player');
  await verify('correct');
  const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'circles.json', mimeType: 'application/json', buffer: await readFile(await file.path()),
  });
  await expect(marks).toHaveCount(2);
  await verify('correct');
});

test('shade next to a colored area clue and change its color while keeping the number', async ({ page }, info) => {
  const { cell, button, mode, verify } = await openBoardExample(page, info, colors, 'number');
  const dark = page.locator('[data-area-color=black] text');
  await expect(dark).toHaveText('2');
  await cell(0, 0);
  await cell(1, 0);
  await verify('possible');
  await cell(0, 1);
  await verify('correct');
  await mode('Editor');
  await button('White clue').click();
  await cell(0, 0);
  await expect(page.locator('[data-area-color=white] text')).toHaveText(['2', '2']);
  await button('Undo').click();
  await expect(dark).toHaveText('2');
  await mode('Player');
  await verify('correct');
});

test('use position weights without writing them to the perimeter sums', async ({ page }, info) => {
  const { cell, button, mode, verify } = await openBoardExample(page, info, boxes, 'outside-sum');
  await expect(page.locator('[data-position-weight=right] text')).toHaveText(['1', '2']);
  await expect(page.locator('[data-position-weight=bottom] text')).toHaveText(['1', '2']);
  await cell(0, 0);
  await cell(1, 1);
  await verify('correct');
  await mode('Editor');
  const sum = page.getByRole('combobox', { name: 'Sum of shaded positions' });
  await sum.selectOption('3');
  await expect(page.locator('[data-clue-side=top][data-clue-index="0"] text')).toHaveText('3');
  await sum.selectOption('');
  await expect(page.locator('[data-clue-side=top][data-clue-index="0"] text')).toHaveText('0');
  await button('Undo').click();
  await button('Undo').click();
  await mode('Player');
  await verify('correct');
});

test('place a tent beside a tree and show the same tent in the provider preview', async ({ page }, info) => {
  const { cell, button, mode, verify } = await openBoardExample(page, info, trees, 'tree');
  await button('Place a tent').click();
  await cell(0, 0);
  await expect(page.locator('[data-tent]')).toHaveCount(0);
  await cell(0, 1);
  await expect(page.locator('[data-tent]')).toHaveCount(1);
  await verify('correct');
  await mode('Editor');
  await button('Solve').click();
  await expect(page.locator('.solver-layer [data-tent]')).toHaveCount(1);
  await button('Exit').click();
});

test('move a star onto an arrow and keep a single target', async ({ page }, info) => {
  const { cell, button, mode, verify } = await openBoardExample(page, info, guides, 'star');
  await cell(1, 1);
  await verify('correct');
  await mode('Editor');
  await button('Star').click();
  await cell(0, 1);
  await expect(page.locator('[data-guide]')).toHaveCount(1);
  await expect(page.locator('[data-guide]')).toHaveAttribute('data-guide', 'star:left');
  await button('Undo').click();
  await expect(page.locator('[data-guide]')).toHaveAttribute('data-guide', 'star');
  await mode('Player');
  await verify('correct');
});

test('split a shared start and goal, then restore both endpoints', async ({ page }, info) => {
  const { cell, button, mode, verify } = await openBoardExample(page, info, paths, 'region');
  await cell(1, 0);
  await verify('correct');
  await mode('Editor');
  await button('S/G Shared start and goal').click();
  await cell(0, 0);
  await expect(page.locator('[data-maze=start-finish]')).toHaveCount(1);
  await expect(page.locator('[data-maze=goal]')).toHaveCount(0);
  await button('G Goal').click();
  await cell(1, 1);
  await expect(page.locator('[data-maze=start]')).toHaveCount(1);
  await expect(page.locator('[data-maze=goal]')).toHaveCount(1);
  await button('Undo').click();
  await expect(page.locator('[data-maze=start-finish]')).toHaveCount(1);
  await button('Undo').click();
  await mode('Player');
  await verify('correct');
});
