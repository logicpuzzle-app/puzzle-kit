import { expect, test } from './fixtures';
import { playCellBoard } from './rule-cell-board';

test('opening or closing the guide refits the board before the next tap, including after zoom', async ({ page }, info) => {
  const { key, verify } = await playCellBoard(page, 'hungarian', 4, !!info.project.use.hasTouch);
  await page.setViewportSize({ width: 320, height: 568 });
  const guide = page.locator('.manual-review summary');
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  const stable = () => grid.evaluate(async el => {
    await document.fonts.ready;
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x, y, width, height };
  });
  const toggle = async () => {
    const before = await stable();
    // Start outside the previous animation frame. Toggling inside it would
    // give ResizeObserver an extra layout pass before the first measurement.
    const first = await guide.evaluate(async summary => {
      if (!(summary instanceof HTMLElement)) throw Error('Missing guide');
      summary.click();
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      const { x, y, width, height } = document.querySelector('.topology-grid-lines,.square-grid-lines')!.getBoundingClientRect();
      return { x, y, width, height };
    });
    return { before, first, settled: await stable() };
  };
  const open = await toggle();
  const close = await toggle();
  expect(open.first).toEqual(open.settled);
  expect(close.first).toEqual(close.settled);
  expect(close.first).toEqual(open.before);
  expect(open.first.height).toBeLessThan(close.first.height);

  const { x, y, width, height } = close.first;
  const tap = [x + width * 3/8, y + height / 8] as const;
  if (info.project.use.hasTouch) await page.touchscreen.tap(...tap);
  else await page.mouse.click(...tap);
  await key('1');
  await expect(page.locator('[data-wall-digit="1"]')).toHaveCount(1);
  await verify('possible');

  await key('Zoom In');
  const zoomedOpen = await toggle();
  const zoomedClose = await toggle();
  expect(zoomedOpen.first).toEqual(zoomedOpen.settled);
  expect(zoomedClose.first).toEqual(zoomedClose.settled);
  expect(zoomedClose.first).toEqual(zoomedOpen.before);
  expect(zoomedOpen.first.width).toBeGreaterThan(open.before.width);
  expect(zoomedOpen.first.width).toBe(zoomedClose.first.width);
});
