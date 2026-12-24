import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

test('a ring puzzle judges the edited partition and explains loose borders', async ({ page }, info) => {
  // All five neighbours must be black. One region admits that answer,
  // splitting it in two makes the quota impossible.
  const puzzle = { topo: 'square', size: 2, h: 2, w: 3, clues: [[1, [5]]],
    items: [{ k: 'region', c: [3, 1, 0, 4, 2, 5], v: 0 }], params: [], m: 'shade' };
  let installed = false;
  await page.route('**/rule-tapa/manifest.json', async route => { installed = true; await route.continue(); });
  await page.route('**/rule-tapa/data/makeroom.json', route => route.fulfill({ json: Array(100).fill(puzzle) }));
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=tapa-makeroom');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const mode = (name: string) => page.locator('.rule-workspace-bar').getByRole('button', { name, exact: true });
  await button('Play example').click();
  await expect(page.locator('iframe.program-board')).toHaveCount(0);
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  const lines = page.locator('#puzzle-canvas .line-layer-problem path:not([stroke-opacity])');
  const status = page.locator('.rule-board-tools [role=status]');
  const submit = async (value: string) => {
    await button('Submit answer').click();
    await expect(status).toHaveAttribute('data-result', value);
  };
  const point = async (row: number, col: number): Promise<[number, number]> => {
    const box = (await grid.boundingBox())!;
    return [box.x + col * box.width / 3, box.y + row * box.height / 2];
  };
  const segment = async (row: number) => {
    await mode('Editor').click();
    await button('Region borders').click();
    await page.mouse.move(...await point(1, 1));
    await page.mouse.down();
    await page.mouse.move(...await point(row, 1), { steps: 12 });
    await page.mouse.up();
    await button('Surrounding runs').click();
    await expect(page.getByRole('textbox', { name: 'Shaded runs around this cell' })).toBeAttached();
    await mode('Player').click();
  };
  await expect(page.locator('#puzzle-canvas .ring-hints text')).toHaveText('5');
  await expect(lines).toHaveCount(0);
  for (const [r, c] of [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]]) {
    const pos = await point(r + .5, c + .5);
    if (info.project.use.hasTouch) await page.touchscreen.tap(...pos);
    else await page.mouse.click(...pos);
  }
  await submit('correct');
  await segment(0);
  await expect(lines).toHaveCount(1);
  await submit('incompleteBorder');
  await expect(status).toContainText('Complete the region borders');
  await segment(2);
  await expect(lines).toHaveCount(2);
  await submit('incorrect');
  await button('Check progress').click();
  await expect(status).toHaveAttribute('data-result', 'conflict');
  await button('Undo').click();
  await submit('incompleteBorder');
  await button('Undo').click();
  await expect(lines).toHaveCount(0);
  await submit('correct');
});
