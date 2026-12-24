import { expect, requireRulePack, test } from './fixtures';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

test('the same shading responds to replacing, undoing and erasing the seam between tiles', async ({ page }, info) => {
  const { mode, button, cell, point, verify } =
    await openBoardExample(page, info, 'tile-boundaries.json', 'edge-tile-seam');
  const paths = page.locator('#puzzle-canvas .line-layer-problem path:not([stroke-opacity])');
  const stroke = async (c: number) => {
    await page.mouse.move(...await point(0, c));
    await page.mouse.down();
    await page.mouse.move(...await point(3, c), { steps: 30 });
    await page.mouse.up();
  };
  await expect(paths).toHaveCount(3);
  for (const row of [0, 1, 2]) await cell(row, 0);
  await verify('correct');
  await mode('Editor');
  await button('Room wall').click();
  await stroke(0);
  await expect(paths).toHaveCount(3);
  await stroke(1);
  await expect(paths).toHaveCount(3);
  await mode('Player');
  await verify('incorrect');
  await button('Undo').click();
  await verify('correct');
  await button('Redo').click();
  await verify('incorrect');
  await mode('Editor');
  await expect(button('Room wall')).toHaveAttribute('aria-pressed', 'true');
  await stroke(1);
  await expect(paths).toHaveCount(0);
  await mode('Player');
  await verify('incorrect');
  await mode('Editor');
  await button('Tile seam').click();
  await stroke(1);
  await expect(paths).toHaveCount(3);
  await mode('Player');
  await verify('correct');
});
