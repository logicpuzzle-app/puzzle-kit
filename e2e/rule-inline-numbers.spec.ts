import { expect, requireRulePack, test } from './fixtures';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('the rule number pad leaves every cell editable, including the bottom row', async ({ page }, info) => {
  const { mode, button, cell, point } = await openBoardExample(page, info, 'shading-set.json', 'neighbor-count');
  const pad = page.locator('.rule-board-tools').getByRole('group', { name: 'numbers', exact: true });
  const key = (name: string) => page.locator('.rule-board-tools').getByRole('button', { name, exact: true });
  const label = (value: string) => page.locator('#puzzle-canvas text').filter({ hasText: new RegExp('^' + value + '$') });
  await mode('Editor');
  await button('Neighbor count (0–8)').click();
  await cell(0, 0);
  await expect(pad).toBeVisible();
  await expect(label('0')).toHaveCount(1);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const hit = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('#puzzle-canvas'),
      await point(r + 0.5, c + 0.5));
    expect(hit).toBe(true);
  }
  await cell(2, 1);
  await key('3').click();
  await expect(label('3')).toHaveCount(1);
  await key('Backspace').click();
  await expect(label('3')).toHaveCount(0);
  await key('?').click();
  await expect(label('[?]')).toHaveCount(1);
  await key('5').click();
  await expect(label('5')).toHaveCount(1);
  await key('Clear').click();
  await expect(label('5')).toHaveCount(0);
  await page.keyboard.press('7');
  await expect(label('7')).toHaveCount(1);
  await mode('Player');
  await expect(pad).toHaveCount(0);
  await button('Undo').click();
  await expect(label('7')).toHaveCount(0);
  await button('Redo').click();
  await expect(label('7')).toHaveCount(1);
});
