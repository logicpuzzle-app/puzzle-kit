import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { roomTotal, twinRooms } from './fixtures/region-readings';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('room totals leave white dots visible inside the cell and can be shaded', async ({ page }, info) => {
  const { button, cell, verify } = await openBoardExample(page, info, roomTotal(), 'region');
  const clues = page.locator('#puzzle-canvas .number-layer-problem text');
  const zero = clues.filter({ hasText: /^0$/ });
  const three = clues.filter({ hasText: /^3$/ });
  const dot = page.locator('.surface-layer-answer circle');
  async function expectSeparate() {
    await expect(dot).toHaveCount(1);
    const box = (await zero.boundingBox())!;
    const mark = (await dot.boundingBox())!;
    const grid = (await page.locator('.topology-grid-lines,.square-grid-lines').first().boundingBox())!;
    expect(mark.y).toBeGreaterThan(box.y + box.height);
    expect(mark.y + mark.height).toBeLessThan(grid.y + grid.height / 2);
    expect(mark.x).toBeGreaterThan(grid.x);
    expect(mark.x + mark.width).toBeLessThan(grid.x + grid.width / 3);
  }
  await button('White').click();
  await cell(0, 0);
  await verify('possible');
  await expectSeparate();
  await button('Zoom In').click();
  await expectSeparate();
  await button('Actual Size (100%)').click();
  await button('Black').click();
  for (const col of [0, 1, 2]) await cell(1, col);
  await expect(three).toHaveAttribute('fill', '#ffffff');
  await expect(zero).toHaveAttribute('fill', '#000000');
  await verify('correct');
  const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'totals.json', mimeType: 'application/json', buffer: await readFile(await file.path()),
  });
  await expectSeparate();
  await verify('correct');
});

test('a question mark can be part of a black tetromino crossing room dividers', async ({ page }, info) => {
  const { button, cell, verify } = await openBoardExample(page, info, roomTotal(true), 'question');
  const question = page.locator('.number-layer-problem text').filter({ hasText: /^\?$/ });
  await cell(0, 0);
  await cell(0, 2);
  await cell(1, 1);
  await verify('incorrect');
  await cell(0, 1);
  await expect(question).toHaveAttribute('fill', '#ffffff');
  await verify('correct');
  await button('Undo').click();
  await expect(question).toHaveAttribute('fill', '#000000');
  await verify('possible');
  await button('Redo').click();
  await verify('correct');
});

test('twin groups allow a white numbered cell and a black question mark', async ({ page }, info) => {
  const { button, cell, verify } = await openBoardExample(page, info, twinRooms(), 'question');
  const clues = page.locator('.number-layer-problem text');
  const question = clues.filter({ hasText: /^\?$/ });
  const number = clues.filter({ hasText: /^1$/ });
  await button('White').click();
  await cell(0, 0);
  await verify('possible');
  await button('Black').click();
  await cell(1, 0);
  await cell(1, 1);
  await cell(0, 1);
  await verify('incorrect');
  await cell(0, 2);
  await expect(question).toHaveAttribute('fill', '#ffffff');
  await expect(number).toHaveAttribute('fill', '#000000');
  await verify('correct');
  await button('Undo').click();
  await verify('possible');
  await button('Redo').click();
  await verify('correct');
});
