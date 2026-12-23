import { expect, requireRulePack, test } from './fixtures';
import { positiveRooms } from './fixtures/region-readings';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('a shaded clue still measures white space in its room after editing and undo', async ({ page }, info) => {
  const { button, cell, mode, verify } = await openBoardExample(page, info, positiveRooms(), 'number');
  const clues = page.locator('#puzzle-canvas .number-layer-problem text');
  await verify('possible');
  await cell(0, 2);
  await expect(clues.filter({ hasText: /^3$/ })).toHaveAttribute('fill', '#ffffff');
  await verify('correct');
  await mode('Editor');
  await button('Number').click();
  await cell(1, 1);
  await expect(clues.filter({ hasText: /^6$/ })).toHaveCount(1);
  await mode('Player');
  await verify('incorrect');
  await button('Undo').click();
  await expect(clues.filter({ hasText: /^5$/ })).toHaveAttribute('fill', '#000000');
  await verify('correct');
});

test('the same room totals can describe conflicting stones or a valid solution', async ({ page }, info) => {
  const { button, cell, verify } = await openBoardExample(page, info, positiveRooms(true), 'region');
  await cell(0, 0);
  await cell(1, 0);
  await verify('conflict');
  await verify('incorrect');
  await button('Undo').click();
  await cell(1, 1);
  await verify('correct');
  await expect(page.locator('.number-layer-problem text[fill="#ffffff"]')).toHaveCount(1);
  await expect(page.locator('.number-layer-problem text[fill="#000000"]')).toHaveCount(1);
});
