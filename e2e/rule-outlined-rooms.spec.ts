import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

test('an outlined region can be removed and redrawn without changing clues or cells outside', async ({ page, browserName }, info) => {
  // The middle clue forces all five other cells to be black. The left and
  // middle columns differ. Comparing the left and right columns must fail.
  const puzzle = { topo: 'square', size: 2, h: 2, w: 3, clues: [[1, [5]]],
    items: [[0, 3], [1, 4]].map(c => ({ k: 'region', c, v: 0 })), params: [], m: 'shade' };
  let installed = false;
  await page.route('**/rule-tapa/manifest.json', async route => { installed = true; await route.continue(); });
  await page.route('**/rule-tapa/data/different.json', route => route.fulfill({ json: Array(100).fill(puzzle) }));
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules/?rule=tapa-different');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const mode = (name: string) => page.locator('.rule-workspace-bar').getByRole('button', { name, exact: true });
  const groups = page.locator('#puzzle-canvas .special-layer-problem > g:has(line)');
  const clue = page.locator('#puzzle-canvas .ring-hints text');
  const status = page.locator('.rule-board-tools [role=status]');
  const check = async (expected: string) => {
    await button(expected === 'conflict' ? 'Check progress' : 'Submit answer').click();
    await expect(status).toHaveAttribute('data-result', expected);
  };
  const point = async (row: number, col: number): Promise<[number, number]> => {
    const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
    const box = (await grid.boundingBox())!;
    return [box.x + (col + 0.5) * box.width / 3, box.y + (row + 0.5) * box.height / 2];
  };
  const tap = async (row: number, col: number) => {
    const pos = await point(row, col);
    if (info.project.use.hasTouch) await page.touchscreen.tap(...pos);
    else await page.mouse.click(...pos);
  };
  const draw = async (col: number) => {
    const [x, y] = await point(0, col);
    const [, end] = await point(1, col);
    if (info.project.use.hasTouch && browserName === 'chromium') {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
      for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent',
        { type: 'touchMove', touchPoints: [{ x, y: y + (end - y) * i / 8, id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, end, { steps: 10 });
      await page.mouse.up();
    }
  };
  await button('Play example').click();
  await expect(groups).toHaveCount(2);
  await expect(clue).toHaveText('5');
  for (const [row, col] of [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]]) await tap(row, col);
  await check('correct');
  await mode('Editor').click();
  await button('Outline region').click();
  await expect(button('Region borders')).toHaveCount(0);
  await tap(0, 1);
  await expect(groups).toHaveCount(1);
  await expect(clue).toHaveText('5');
  await draw(0);
  await expect(groups).toHaveCount(1);
  await draw(2);
  await expect(groups).toHaveCount(2);
  await expect(groups.last().locator('line')).toHaveCount(6);
  await button('Surrounding runs').click();
  await expect(page.getByRole('textbox', { name: 'Shaded runs around this cell' })).toBeAttached();
  await mode('Player').click();
  await check('incorrect');
  await check('conflict');
  await button('Undo').click();
  await expect(groups).toHaveCount(1);
  await button('Undo').click();
  await expect(groups).toHaveCount(2);
  await check('correct');
});
