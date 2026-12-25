import { expect, requireRulePack, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';
import { installTapaExample } from './tapa-examples';

requireRulePack('tapa');

test('answer feedback keeps the same cell under a tap after checking and undo', async ({ page }, info) => {
  await page.setViewportSize({ width: 412, height: 839 });
  await installTapaExample(page, 'thermometer', {
    topo: 'square', h: 6, w: 6, size: 6, m: 'shade', params: [], clues: [], items: [{ k: 'thermo', c: [8, 7], v: 0 }],
  });
  const { mark, key, verify } = await playCellBoard(page, 'thermometer', 6, !!info.project.use.hasTouch);
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  // Include the resize observer's update. The previous frame can still
  // show the position from before the controls wrapped onto another line.
  const position = () => grid.evaluate(async node => {
    await document.fonts.ready;
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const { x, y, width, height } = node.getBoundingClientRect();
    return { x, y, width, height };
  });
  const original = await position();
  const status = page.locator('.rule-board-tools [role=status]');
  await expect(status).toHaveCount(1);
  await key('Black');
  await mark(8);
  await verify('possible');
  expect(await position()).toEqual(original);
  await verify('correct');
  await expect(status).toHaveText('Correct.');
  expect(await position()).toEqual(original);
  await key('Undo');
  await mark(7);
  await verify('incorrect');
  expect(await position()).toEqual(original);
  await key('Undo');
  await expect(status).toHaveText('Unmarked cells count as white on submission.');
  expect(await position()).toEqual(original);
});
