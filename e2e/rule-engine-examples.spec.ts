import { expect, requireRulePack, test } from './fixtures';
import { combinationSeries, engineSeries } from './fixtures/engine-examples';

requireRulePack('engine');

test('leaving the catalog cancels a pending example even after returning to the same rule', async ({ page }) => {
  const { pack, body } = engineSeries();
  let installed = false;
  await page.route('**/rule-engine/manifest.json', route => {
    installed = true;
    return route.fulfill({ json: pack });
  });
  let release!: () => void;
  let requests = 0;
  const hold = new Promise<void>(next => { release = next; });
  await page.route('**/rule-engine/data/lots.json', async route => {
    if (++requests === 1) await hold;
    await route.fulfill({ contentType: 'application/json', body });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=lots');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  const launch = page.locator('.rule-builtin');
  const play = launch.getByRole('button', { name: 'Play example' });
  await launch.getByRole('combobox').selectOption('2');
  try {
    await play.click();
    await expect.poll(() => requests).toBe(1);
    await launch.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('button', { name: 'Back to rules' }).click();
    await expect(play).toBeEnabled({ timeout: 5000 });
    await expect(launch.getByRole('combobox')).toHaveValue('2');
    await play.click();
    await expect.poll(() => requests).toBe(2);
    await expect(page.locator('.rule-workspace-bar strong')).toContainText('Rooms #2');
  } finally {
    release();
  }
});

test('numbered combinations use the installed series and submit the selected room totals', async ({ page }, info) => {
  const { record, pack, body } = combinationSeries();
  let installed = false;
  await page.route('**/rule-engine/manifest.json', route => {
    installed = true;
    return route.fulfill({ json: pack });
  });
  await page.route('**/rule-engine/data/kit/' + record.exampleDigest + '.json',
    route => route.fulfill({ contentType: 'application/json', body }));
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=' + record.recordId);
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  const launch = page.locator('.rule-builtin');
  await launch.getByRole('combobox', { name: 'Example number' }).selectOption('2');
  await launch.getByRole('button', { name: 'Play example' }).click();
  await expect(page.locator('.rule-workspace-bar strong')).toContainText('#2');
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  for (const row of [0, 1, 2]) for (const col of [1, 2]) {
    const box = (await grid.boundingBox())!;
    const x = box.x + (col + .5) * box.width / 3;
    const y = box.y + (row + .5) * box.height / 3;
    if (info.project.use.hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  }
  await page.getByRole('button', { name: 'Submit answer' }).click();
  await expect(page.locator('.rule-board-tools [role=status]')).toHaveAttribute('data-result', 'correct');
});

test('numbered examples keep separate sessions and ignore stale files and delayed loads', async ({ page }) => {
  const { pack, body } = engineSeries();
  let installed = false;
  await page.route('**/rule-engine/manifest.json', route => {
    installed = true;
    return route.fulfill({ json: pack });
  });
  let count = 0;
  let release!: () => void;
  const delay = new Promise<void>(next => { release = next; });
  await page.route('**/rule-engine/data/lots.json', async route => {
    const n = ++count;
    if (n === 1) await delay;
    await route.fulfill({ contentType: 'application/json', body: n === 2 ? body + ' ' : body });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=lots');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  const launch = page.locator('.rule-builtin');
  const select = launch.getByRole('combobox', { name: 'Example number' });
  const play = launch.getByRole('button', { name: 'Play example' });
  await expect(select.locator('option')).toHaveText(['#1', '#2']);
  await play.click();
  await expect.poll(() => count).toBe(1);
  await select.selectOption('2');
  release();
  await play.click();
  await expect(launch.getByRole('alert')).toBeVisible();
  const bar = page.locator('.rule-workspace-bar');
  await expect(bar).toHaveCount(0);
  const lines = page.locator('#puzzle-canvas .line-layer-problem path:not([stroke-opacity])');
  const open = async (number: number) => {
    await select.selectOption(String(number));
    await play.click();
    await expect(bar.locator('strong')).toContainText('Rooms #' + number);
    await expect(page.locator('iframe.program-board')).toHaveCount(0);
    await expect(lines).toHaveCount(number === 1 ? 0 : 2);
    await page.getByRole('button', { name: 'Check progress' }).click();
    await expect(page.locator('.rule-board-tools [role=status]')).toHaveAttribute('data-result',
      number === 1 ? 'possible' : 'conflict');
  };
  const back = bar.getByRole('button', { name: 'Back to rules' });
  await open(2);
  await back.click();
  await open(1);
  const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
  const box = (await grid.boundingBox())!;
  await page.mouse.click(box.x + box.width / 4, box.y + box.height / 4);
  const undo = page.getByRole('button', { name: 'Undo', exact: true }).first();
  await expect(undo).toBeEnabled();
  await back.click();
  await open(2);
  await expect(undo).toBeDisabled();
  await back.click();
  await open(1);
  await expect(undo).toBeEnabled();
});
