import { test, expect } from './fixtures';
import { openBoardExample } from './rule-board-example';
import { playCellBoard } from './rule-cell-board';

test('a small room board uses available space without changing touch targets or manual zoom', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 855 });
  const { cell, verify, mode, button, stroke } = await openBoardExample(page, info, 'room-shading-set.json', 'region');
  const reset = button('Actual Size (100%)');
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  await expect(reset).toHaveText('150%');
  const width = async () => (await grid.boundingBox())!.width;
  const original = await width();
  for (const row of [0, 1, 2]) await cell(row, 0);
  await verify('correct');
  await reset.click();
  await expect(reset).toHaveText('100%');
  await page.locator('.manual-review summary').click();
  await page.setViewportSize({ width: 820, height: 740 });
  await expect.poll(width).toBeCloseTo(original / 1.5, 1);
  await page.locator('.manual-review summary').click();
  await mode('Editor');
  await button('Region borders').click();
  await stroke(1, 1, 2, 1);
  await mode('Player');
  await verify('incorrect');
  await button('Undo').click();
  await verify('correct');
});

test('resizing a rule guide preserves the center of a manually enlarged puzzle', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 855 });
  const { button } = await openBoardExample(page, info, 'room-values.json', 'number');
  const guide = page.locator('.manual-review summary');
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  const measure = () => grid.evaluate(el => {
    const box = el.getBoundingClientRect();
    const area = document.getElementById('puzzle-canvas')!.getBoundingClientRect();
    return [box.width, box.left - area.left + (box.width - area.width) / 2,
      box.top - area.top + (box.height - area.height) / 2];
  });
  await button('Zoom In').click();
  await button('Zoom In').click();
  const zoomed = await measure();
  expect(zoomed[0]).toBeGreaterThan(105);
  const drift = async () => Math.max(...(await measure()).map((value, index) => Math.abs(value - zoomed[index])));
  for (const expanded of [true, false]) {
    await guide.click();
    expect(await page.locator('.manual-review').evaluate(e => e.hasAttribute('open'))).toBe(expanded);
    await expect.poll(drift).toBeLessThan(0.5);
  }
  await page.setViewportSize({ width: 736, height: 414 });
  await expect.poll(drift).toBeLessThan(0.5);
});

test('the rule, the bottom row and the input box fit together in a short workspace', async ({ page }, info) => {
  const example = {"topo":"square","size":6,"h":6,"w":6,"clues":[[3,[2,2]],[6,[1,2]],[7,[1,5]],[9,[7]],[11,[4]],[13,[2,3]],[17,[4]],[20,[3,2]],[21,[1,4]],[24,[3]],[27,[1,4]],[28,[6]],[30,[1]],[31,[3]]],"items":[],"params":[],"m":"shade"};
  let installed = false;
  await page.route('**/rule-tapa/manifest.json', async route => { installed = true; await route.fallback(); });
  await page.route('**/rule-tapa/data/tapa.json', route => route.fulfill({ json: Array(100).fill(example) }));
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'ja'));
  await page.setViewportSize({ width: 390, height: 855 });
  await page.goto('/rules?rule=tapa-tapa');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  await page.locator('.rule-builtin').getByRole('button', { name: '例題を解く' }).click();
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  const guide = page.locator('.manual-review summary');
  const fits = () => grid.evaluate(el => {
    const r = el.getBoundingClientRect();
    const frame = document.getElementById('puzzle-canvas')!.getBoundingClientRect();
    const bar = document.querySelector('[data-canvas-zoom]')!.getBoundingClientRect();
    return r.width > 60 && r.height > 60 &&
      r.top >= frame.top && r.left >= frame.left && r.bottom <= frame.bottom && r.right <= frame.right &&
      (r.right < bar.left || r.bottom < bar.top) && document.documentElement.scrollWidth <= window.innerWidth;
  });
  await expect.poll(fits).toBe(true);
  const original = (await grid.boundingBox())!;
  await guide.click();
  await expect.poll(fits).toBe(true);
  for (const [width, height] of [[320, 568], [844, 390], [390, 855]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(fits).toBe(true);
  }
  await guide.click();
  await expect.poll(async () => Math.abs((await grid.boundingBox())!.y - original.y)).toBeLessThan(1);
  await page.locator('.rule-workspace-bar').getByRole('button', { name: '作問' }).click();
  const enter = async (row: number, col: number, value: string) => {
    const box = (await grid.boundingBox())!;
    const x = box.x + (col + 0.5) * box.width / example.w;
    const y = box.y + (row + 0.5) * box.height / example.h;
    if (info.project.use.hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await expect(page.getByRole('textbox', { name: '周囲の黒マスのかたまり' })).toHaveValue(value);
    await expect.poll(fits).toBe(true);
  };
  await enter(1, 5, '4');
  await page.setViewportSize({ width: 320, height: 568 });
  await expect.poll(fits).toBe(true);
  await enter(5, 0, '1');
});

test('a small ring board uses available space and keeps an explicit actual-size choice', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 1220, height: 920 });
  const { key, mark, paint } = await playCellBoard(page, 'telescopic', 4, isMobile, 1, 8);
  const bar = page.locator('[data-canvas-zoom]');
  const reset = bar.getByRole('button', { name: 'Actual Size (100%)' });
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  await expect(reset).toHaveText('150%');
  const large = (await grid.boundingBox())!;
  await key('Black');
  await mark(1);
  await expect(paint).toHaveCount(1);
  await reset.click();
  await expect(reset).toHaveText('100%');
  const width = async () => (await grid.boundingBox())!.width;
  await expect.poll(width).toBeCloseTo(large.width / 1.5, 1);
  await page.locator('.manual-review summary').click();
  await page.setViewportSize({ width: 940, height: 800 });
  await expect(reset).toHaveText('100%');
  await expect.poll(width).toBeCloseTo(large.width / 1.5, 1);
  await expect(paint).toHaveCount(1);
});
