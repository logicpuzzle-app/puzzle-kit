import { test, expect } from './fixtures';
test.use({ hasTouch: true });

for (const shape of ['square', 'hex']) {
  test(`touch tap excludes and restores a ${shape} cell`, async ({ page }) => {
    await page.goto(`/harness.html?scenario=${shape}-exclusion`);
    const cells = page.locator('.topology-grid-background > polygon, .topology-grid-layer > polygon');
    await expect(cells).not.toHaveCount(0);
    const count = await cells.count();
    await cells.nth(14).scrollIntoViewIfNeeded();
    const box = (await cells.nth(14).boundingBox())!;
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.touchscreen.tap(x, y);
    await expect(cells).toHaveCount(count - 1);
    await page.touchscreen.tap(x, y);
    await expect(cells).toHaveCount(count);
  });
}

test('touch tap enters a number that can be undone', async ({ page }) => {
  await page.goto('/harness.html?scenario=number');
  const cell = page.locator('.topology-grid-background > polygon').nth(14);
  await cell.tap();
  await expect(page.locator('.number-layer-problem text')).toHaveCount(1);
  await page.getByTitle(/Undo \(Ctrl\+Z\)/).first().tap();
  await expect(page.locator('.number-layer-problem text')).toHaveCount(0);
});

test('the cursor follows the painted cell when switching between touch and mouse', { tag: '@production' }, async ({ page }) => {
  await page.goto('/master');
  await page.getByRole('button', { name: 'Problem', exact: true }).tap();
  await page.getByRole('button', { name: 'Surface', exact: true }).tap();
  const marks = page.locator('.surface-layer-problem > *');
  const cursor = page.locator('[data-cursor="true"] :is(polygon,rect)[stroke-width]');
  // Three adjacent cell centers in the default document, transformed to the viewport.
  const points = await page.locator('svg#puzzle-canvas > g').first().evaluate(g =>
    [80, 120, 160].map(x => {
      const p = new DOMPoint(x, 80).matrixTransform((g as SVGGraphicsElement).getScreenCTM()!);
      return { x: p.x, y: p.y };
    })
  );
  for (const [index, point] of points.entries()) {
    if (index === 1) {
      await page.mouse.click(point.x, point.y);
      // Leave the board so the hover outline cannot be mistaken for the selection.
      await page.mouse.move(0, 0);
    } else await page.touchscreen.tap(point.x, point.y);
    await expect(marks).toHaveCount(index + 1);
    await expect(cursor).toHaveCount(1);
    await expect.poll(async () => {
      const box = await cursor.boundingBox();
      return !!box && box.x < point.x && point.x < box.x + box.width &&
        box.y < point.y && point.y < box.y + box.height;
    }).toBe(true);
  }
  await page.getByTitle(/Undo \(Ctrl\+Z\)/).first().tap();
  await expect(marks).toHaveCount(2);
});
