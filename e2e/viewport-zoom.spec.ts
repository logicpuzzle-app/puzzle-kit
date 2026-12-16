import { test, expect } from './fixtures';
import { openBoardExample } from './rule-board-example';

test('toolbar, canvas controls and shortcuts preserve the point under the viewport center', async ({ page }) => {
  await page.goto('/harness.html?scenario=free-segment');
  const canvas = page.locator('#puzzle-canvas');
  await expect(canvas).toBeVisible();
  const measure = () => canvas.evaluate(el => {
    const b = el.getBoundingClientRect();
    const transform = el.querySelector('g[transform]') as SVGGElement;
    const m = transform.getScreenCTM()!;
    const world = new DOMPoint(b.left + b.width / 2, b.top + b.height / 2).matrixTransform(m.inverse());
    return { x: world.x, y: world.y, scale: m.a };
  });
  const button = (label: string) => page.getByRole('button', { name: label, exact: true }).last();
  await button('Actual Size (100%)').click();
  const original = await measure();
  async function at(factor: number) {
    const current = await measure();
    expect(current.scale / original.scale).toBeCloseTo(factor, 3);
    expect(current.x).toBeCloseTo(original.x, 2);
    expect(current.y).toBeCloseTo(original.y, 2);
  }
  await page.getByTitle('Zoom In (Ctrl++)', { exact: true }).click();
  await at(1.2);
  await button('Zoom Out').click();
  await at(1);
  await page.keyboard.press('Control+Equal');
  await at(1.2);
  await page.keyboard.press('Control+Minus');
  await at(1);
  await page.keyboard.press('Control+0');
  await at(1);
});

test('a small board stays centered when enlarged in both the number player and editor', async ({ page }, info) => {
  const { mode, button, cell } = await openBoardExample(page, info, 'room-values.json', 'number');
  const canvas = page.locator('#puzzle-canvas');
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  for (const editing of [false, true]) {
    if (editing) await mode('Editor');
    for (let i = 0; i < 6; i++) await button('Zoom In').click();
    const scene = (await canvas.boundingBox())!;
    const b = (await grid.boundingBox())!;
    expect(b.width).toBeGreaterThan(230);
    expect(Math.abs(b.x + (b.width - scene.width) / 2 - scene.x)).toBeLessThan(1);
    expect(Math.abs(b.y + (b.height - scene.height) / 2 - scene.y)).toBeLessThan(1);
    const before = await canvas.locator('text').count();
    await cell(editing ? 1 : 0, editing ? 0 : 1);
    await expect(canvas.locator('text')).toHaveCount(before + 1);
    await button('Actual Size (100%)').click();
    const reset = (await grid.boundingBox())!;
    expect(Math.abs(reset.x + (reset.width - scene.width) / 2 - scene.x)).toBeLessThan(1);
    expect(Math.abs(reset.y + (reset.height - scene.height) / 2 - scene.y)).toBeLessThan(1);
  }
});
