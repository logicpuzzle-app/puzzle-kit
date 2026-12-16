import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

test('a clue that counts the opposite color stays legible and can complete the answer', async ({ page }, info) => {
  const puzzle = { topo: 'square', size: 3, h: 3, w: 3, clues: [[0, [3]], [1, [1]], [3, [1]], [4, [1]], [8, [0]]],
    items: [], params: [], m: 'shade', pc: 1 };
  let installed = false;
  await page.route('**/rule-tapa/manifest.json', async route => { installed = true; await route.continue(); });
  await page.route('**/rule-tapa/data/twilight.json', route => route.fulfill({ json: Array(100).fill(puzzle) }));
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=tapa-twilight');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  await button('Play example').click();
  const clue = page.locator('#puzzle-canvas .ring-hints [aria-label="3"] text');
  const status = page.locator('.rule-board-tools [role=status]');
  await expect(clue).toBeVisible();
  await expect(clue).toHaveCSS('fill', 'rgb(0, 0, 0)');
  await button('Submit answer').click();
  await expect(status).toHaveAttribute('data-result', 'incorrect');
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  const box = (await grid.boundingBox())!;
  const x = box.x + box.width / (2 * puzzle.w), y = box.y + box.height / (2 * puzzle.h);
  if (info.project.use.hasTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await expect(clue).toHaveCSS('fill', 'rgb(255, 255, 255)');
  await button('Check progress').click();
  await expect(status).toHaveAttribute('data-result', 'possible');
  await button('Submit answer').click();
  await expect(status).toHaveAttribute('data-result', 'correct');
  await button('Undo').click();
  await expect(clue).toHaveCSS('fill', 'rgb(0, 0, 0)');
  await button('Submit answer').click();
  await expect(status).toHaveAttribute('data-result', 'incorrect');
  await button('Editor').click();
  await button('Solve').click();
  await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
  await expect(page.locator('#puzzle-canvas [class*="solver"] *').first()).toBeAttached();
});
