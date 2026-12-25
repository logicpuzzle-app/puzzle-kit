import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { regionReading } from './fixtures/region-readings';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('white clues and walls change a region independently and survive undo and reopening', async ({ page }, info) => {
  const { button, mode, verify, cell, stroke } = await openBoardExample(page, info, regionReading(), 'region');
  const borders = page.locator('#puzzle-canvas .line-layer-problem path:not([stroke-opacity])');
  await expect(borders).toHaveCount(3);
  await cell(0, 0);
  await cell(1, 0);
  await verify('possible');
  await cell(0, 1);
  await cell(0, 2);
  await cell(1, 1);
  await verify('correct');
  await mode('Editor');
  await button('Region borders').click();
  await stroke(1, 1, 1, 0);
  await expect(borders).toHaveCount(2);
  await mode('Player');
  await verify('conflict');
  await button('Undo').click();
  await expect(borders).toHaveCount(3);
  await verify('correct');
  await mode('Editor');
  await button('Number (0 and up)').click();
  const clues = page.locator('#puzzle-canvas .number-layer-problem text');
  // Tapping a number increments it. The keypad entry makes a second edit.
  await cell(0, 0);
  await expect(clues.filter({ hasText: /^2$/ })).toHaveCount(2);
  await page.locator('.rule-board-tools').getByRole('button', { name: '0', exact: true }).click();
  await expect(clues.filter({ hasText: /^0$/ })).toHaveCount(1);
  await mode('Player');
  await verify('incorrect');
  await button('Undo').click();
  await expect(clues.filter({ hasText: /^2$/ })).toHaveCount(2);
  await button('Undo').click();
  await expect(clues.filter({ hasText: /^1$/ })).toHaveCount(1);
  await verify('correct');
  const [download] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
  await page.reload();
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'regions.json', mimeType: 'application/json', buffer: await readFile(await download.path()),
  });
  await expect(borders).toHaveCount(3);
  await verify('correct');
});
