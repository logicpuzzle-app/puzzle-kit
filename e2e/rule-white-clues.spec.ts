import { expect, requireRulePack, test } from './fixtures';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('white clues block painting, and undo restores an answer covered by a new clue', async ({ page }, info) => {
  const { mode, button, cell, verify } = await openBoardExample(page, info, 'shading-set.json', 'neighbor-count');
  const marks = page.locator('.surface-layer-answer polygon,.surface-layer-answer rect');
  const clues = page.locator('#puzzle-canvas text');
  await button('Black').click();
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) await cell(r, c);
  await expect(marks).toHaveCount(8);
  await verify('possible');
  await verify('correct');
  await mode('Editor');
  await cell(0, 0);
  await expect(clues.filter({ hasText: /^0$/ })).toHaveCount(1);
  await expect(marks).toHaveCount(7);
  await page.locator('.rule-board-tools').getByRole('button', { name: '?', exact: true }).click();
  await expect(clues.filter({ hasText: /^\?$/ })).toHaveCount(1);
  await mode('Player');
  await button('Black').click();
  await cell(0, 0);
  await expect(marks).toHaveCount(7);
  await verify('conflict');
  await button('Undo').click();
  await expect(clues.filter({ hasText: /^0$/ })).toHaveCount(1);
  await expect(marks).toHaveCount(7);
  await button('Undo').click();
  await expect(clues).toHaveText(['8']);
  await expect(marks).toHaveCount(8);
  await verify('correct');
  await button('Redo').click();
  await expect(marks).toHaveCount(7);
  await verify('incorrect');
});
