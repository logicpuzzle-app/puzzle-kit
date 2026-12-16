import { test, expect } from './fixtures';
import { openBoardExample } from './rule-board-example';

test('a room divider can start on the outer half of a frame stroke without marking the perimeter', async ({ page }, info) => {
  const { button, cell, mode, verify, point } = await openBoardExample(page, info, 'room-values.json', 'region');
  const edges = page.locator('#puzzle-canvas .line-layer-problem path:not([stroke-opacity])');
  const key = (name: string) => page.locator('.rule-board-tools').getByRole('button', { name, exact: true });
  const stroke = async (r: number, c: number, y: number, x: number) => {
    await page.mouse.move(...await point(r, c));
    await page.mouse.down();
    await page.mouse.move(...await point(y, x), { steps: 24 });
    await page.mouse.up();
  };
  await mode('Editor');
  await button('Region borders').click();
  await expect(edges).toHaveCount(2);
  await stroke(1, -0.01, 1, 2.01);
  await expect(edges).toHaveCount(0);
  await mode('Player');
  await cell(0, 1);
  await expect(key('4')).toBeEnabled();
  await button('Undo').click();
  await button('Undo').click();
  await expect(edges).toHaveCount(2);
  await expect(key('3')).toBeDisabled();
  await button('Redo').click();
  await expect(edges).toHaveCount(0);
  await button('Redo').click();
  await expect(key('4')).toBeEnabled();
  await mode('Editor');
  await button('Region borders').click();
  await stroke(0, 0, 0, 2);
  await expect(edges).toHaveCount(0);
  await stroke(-0.01, 1, 2.01, 1);
  await expect(edges).toHaveCount(2);
  await mode('Player');
  await verify('conflict');
});
