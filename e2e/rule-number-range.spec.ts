import { expect, requireRulePack, test } from './fixtures';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('a bounded clue clears at its maximum and rejects a ninth neighbor from every input path', async ({ page }, info) => {
  const { mode, button, cell, verify } = await openBoardExample(page, info, 'shading-set.json', 'neighbor-count');
  const keys = page.locator('.rule-board-tools');
  const key = (name: string) => keys.getByRole('button', { name, exact: true });
  const marks = page.locator('#puzzle-canvas text');
  await mode('Editor');
  await button('Neighbor count (0–8)').click();
  await cell(1, 1);
  await expect(marks).toHaveCount(0);
  await expect(key('9')).toBeDisabled();
  await page.keyboard.press('9');
  await expect(marks).toHaveCount(0);
  await key('8').click();
  await page.keyboard.press('9');
  await expect(marks).toHaveText(['8']);
  await key('?').click();
  await expect(marks).toHaveText(['?']);
  await key('0').click();
  await expect(marks).toHaveText(['0']);
  await mode('Player');
  await verify('correct');
  await button('Undo').click();
  await expect(marks).toHaveText(['?']);
  await button('Redo').click();
  await expect(marks).toHaveText(['0']);
  await verify('correct');
});
