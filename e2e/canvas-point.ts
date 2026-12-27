import type { Page } from '@playwright/test';

export async function point(page: Page, x: number, y: number, space: 'board' | 'viewport' = 'board') {
  await page.locator('#puzzle-canvas').scrollIntoViewIfNeeded();
  // Grid points are local to the board. Rotations and padding are applied
  // inside the viewport group, so use the same transform as pointer handling.
  const target = space === 'board' ? page.locator('#puzzle-canvas [data-board-coordinates]')
    : page.locator('#puzzle-canvas > g').first();
  return target.evaluate((group, p) => {
    const matrix = (group as SVGGraphicsElement).getScreenCTM();
    if (!matrix) throw new Error('No canvas transform');
    const screen = new DOMPoint(p.x, p.y).matrixTransform(matrix);
    return { x: screen.x, y: screen.y };
  }, { x, y });
}
