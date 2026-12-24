import { test, expect } from './fixtures';
import { openBoardExample } from './rule-board-example';

test('the first frame after closing the number pad is safe to tap, including at manual zoom', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 855 });
  const { mode, button, cell } = await openBoardExample(page, info, 'shade-and-loop.json', 'side-count');
  const tools = page.locator('.rule-board-tools');
  const marks = page.locator('.surface-layer-answer polygon,.surface-layer-answer rect');
  await cell(1, 2);
  await expect(marks).toHaveCount(1);
  await mode('Editor');
  const exclude = tools.getByRole('button', { name: 'Excluded cell', exact: true });
  const number = tools.getByRole('button', { name: /^Number/ }).first();
  await expect(number).toHaveAttribute('aria-pressed', 'true');

  // Record the first frame itself. Waiting for a stable element would miss
  // a whole frame with the previous tool's coordinates.
  const switchTool = () => exclude.evaluate(async button => {
    const measure = () => {
      const rect = document.querySelector('.topology-grid-lines,.square-grid-lines')!.getBoundingClientRect();
      return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
    };
    const frame = () => new Promise<ReturnType<typeof measure>>(resolve => requestAnimationFrame(() => resolve(measure())));
    await document.fonts.ready;
    await frame();
    const before = await frame();
    if (!(button instanceof HTMLButtonElement)) throw Error('Expected the excluded cell tool');
    button.click();
    const first = await frame();
    await frame();
    return { before, first, settled: await frame() };
  });
  const { before, first, settled } = await switchTool();
  expect(first).toEqual(settled);
  expect(first.y).toBeGreaterThan(before.y);
  const x = first.x + first.width * 5/6;
  const y = first.y + first.height * 3/4;
  if (info.project.use.hasTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await expect(marks).toHaveCount(0);

  await number.click();
  await button('Zoom In').click();
  const zoomed = await switchTool();
  expect(zoomed.first).toEqual(zoomed.settled);
  expect(zoomed.first.width).toBeCloseTo(zoomed.before.width, 2);
  expect(zoomed.first.width).toBeGreaterThan(first.width);
  expect(zoomed.first.y - zoomed.before.y).toBeCloseTo(first.y - before.y, 2);
});
