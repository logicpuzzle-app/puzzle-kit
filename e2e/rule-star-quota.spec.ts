import { expect, requireRulePack, test } from './fixtures';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('a star quota belongs to the board, with exclusive marks, undo and redo', async ({ page }, info) => {
  const { mode, verify, cell, button } = await openBoardExample(page, info, 'star-counts.json', 'region');
  const marks = page.locator('.symbol-layer-answer > g');
  await verify('possible');
  for (const i of [0, 1, 2]) await cell(i, i);
  await verify('incorrect');
  await button('No star').click();
  await cell(0, 0);
  await expect(marks).toHaveCount(3);
  await button('Star').click();
  await cell(0, 0);
  await expect(marks).toHaveCount(3);
  for (const [r, c] of [[0, 1], [1, 2], [2, 0]]) await cell(r, c);
  await verify('correct');
  await mode('Editor');
  const quota = page.getByLabel('Stars per group', { exact: true });
  await expect(quota).toHaveValue('2');
  await quota.selectOption('1');
  await mode('Player');
  await verify('conflict');
  await verify('incorrect');
  await button('Undo').click();
  await verify('correct');
  await button('Redo').click();
  await verify('incorrect');
});
