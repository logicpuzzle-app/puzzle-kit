import { expect, requireRulePack, test } from './fixtures';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('number actions lock givens, follow room edits and restore a displaced answer in one undo', async ({ page }, info) => {
  const { button, cell, mode, verify, point } = await openBoardExample(page, info, 'room-values.json', 'number');
  const keys = page.locator('.rule-board-tools');
  const key = (name: string) => keys.getByRole('button', { name, exact: true });
  const marks = page.locator('#puzzle-canvas text');
  await verify('possible');
  await verify('incorrect');
  await cell(0, 0);
  await expect(key('2')).toBeDisabled();
  await page.keyboard.press('2');
  await expect(marks).toHaveText(['1', '1']);
  await cell(0, 1);
  await expect(key('2')).toBeEnabled();
  await expect(key('3')).toBeDisabled();
  await verify('conflict');
  await key('2').click();
  await cell(1, 0);
  await page.keyboard.press('2');
  await verify('correct');
  await mode('Editor');
  await cell(1, 0);
  await expect(marks).toHaveCount(4);
  await mode('Player');
  await verify('incorrect');
  await button('Undo').click();
  await verify('correct');
  await button('Redo').click();
  await verify('conflict');
  await button('Undo').click();
  await mode('Editor');
  await button('Region borders').click();
  const edges = page.locator('#puzzle-canvas .line-layer-problem path:not([stroke-opacity])');
  await expect(edges).toHaveCount(2);
  for (const col of [0, 2]) {
    await page.mouse.move(...await point(1, 1));
    await page.mouse.down();
    await page.mouse.move(...await point(1, col), { steps: 15 });
    await page.mouse.up();
  }
  await expect(edges).toHaveCount(0);
  await mode('Player');
  await cell(0, 1);
  await expect(key('4')).toBeEnabled();
  await button('Undo').click(); // last digit
  await button('Undo').click();
  await button('Undo').click();
  await expect(edges).toHaveCount(2);
  await verify('correct');
  await cell(0, 1);
  await expect(key('3')).toBeDisabled();
});
