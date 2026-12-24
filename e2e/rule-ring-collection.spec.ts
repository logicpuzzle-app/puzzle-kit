import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

test('a file takes priority over a pending branch example and can be cancelled', async ({ page }) => {
  let installed = false;
  await page.route('**/rule-tapa/manifest.json', async route => { installed = true; await route.fallback(); });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=tapa-tapa&branch=rv-tapa-islands');
  const catalog = page.locator('.rule-catalog');
  await expect(catalog).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const branch = page.locator('.variant-preview');
  const open = branch.getByRole('button', { name: 'Open in Kit' });
  await branch.getByRole('combobox').selectOption('79');
  let release!: () => void;
  const hold = new Promise<void>(next => { release = next; });
  const manifest = '**/rule-tapa/manifest.json';
  const example = '**/rule-tapa/data/islands.json';
  await page.route(example, async route => { await hold; await route.fallback(); }, { times: 1 });
  await page.route(manifest, async route => { await hold; await route.fallback(); }, { times: 1 });
  try {
    await Promise.all([page.waitForRequest(example), open.click()]);
    await Promise.all([
      page.waitForRequest(manifest),
      page.locator('.rule-db-bar input[type=file]').setInputFiles({
        name: 'cancelled.json', mimeType: 'application/json', buffer: Buffer.from('invalid'),
      }),
    ]);
    await expect(catalog).toHaveJSProperty('inert', true, { timeout: 5000 });
    await expect(catalog.locator('button[aria-busy=true]')).toHaveCount(0);
    await page.locator('.rule-db-status').getByRole('button', { name: 'Cancel loading' }).click();
    await expect(page.getByRole('button', { name: 'Open JSON' })).toBeFocused();
    await expect(catalog).toHaveJSProperty('inert', false);
    await expect(catalog).toHaveAttribute('aria-busy', 'false');
  } finally {
    release();
  }
  await expect(branch.getByRole('combobox')).toHaveValue('79');
  await expect(page.locator('.rule-workspace')).toHaveCount(0);
  await open.click();
  await expect(page.locator('.rule-workspace-bar strong')).toHaveText('Tapa Islands #79');
  await page.getByRole('button', { name: 'Back to rules' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

for (const latest of ['base', 'branch'] as const) {
  test(`the last example requested from the catalog or tree wins (${latest})`, async ({ page }) => {
    let installed = false;
    await page.route('**/rule-tapa/manifest.json', async route => { installed = true; await route.fallback(); });
    await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
    await page.goto('/rules?rule=tapa-tapa&branch=rv-tapa-islands');
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
    const base = page.locator('.rule-builtin');
    const branch = page.locator('.variant-preview');
    await base.getByRole('combobox').selectOption('3');
    await branch.getByRole('combobox').selectOption('79');
    const choices = {
      base: { panel: base, button: 'Play example', file: 'tapa', title: 'Tapa #3' },
      branch: { panel: branch, button: 'Open in Kit', file: 'islands', title: 'Tapa Islands #79' },
    };
    const first = choices[latest === 'base' ? 'branch' : 'base'];
    const last = choices[latest];
    let release!: () => void;
    const hold = new Promise<void>(next => { release = next; });
    await page.route('**/rule-tapa/data/*.json', async route => { await hold; await route.fallback(); });
    try {
      for (const { panel, button, file } of [first, last]) {
        await Promise.all([
          page.waitForRequest('**/rule-tapa/data/' + file + '.json'),
          panel.getByRole('button', { name: button, exact: true }).click(),
        ]);
      }
      await expect(first.panel.getByRole('button', { name: first.button, exact: true })).toBeEnabled({ timeout: 5000 });
      await expect(last.panel.getByRole('button', { name: 'Cancel loading' })).toBeVisible();
      await expect(page.getByRole('alert')).toHaveCount(0);
    } finally {
      release();
    }
    await expect(page.locator('.rule-workspace-bar strong')).toHaveText(last.title);
    await page.getByRole('button', { name: 'Back to rules' }).click();
    await expect(base.getByRole('combobox')).toHaveValue('3');
    await expect(branch.getByRole('combobox')).toHaveValue('79');
    await first.panel.getByRole('button', { name: first.button, exact: true }).click();
    await expect(page.locator('.rule-workspace-bar strong')).toHaveText(first.title);
  });
}

test('a slow example can be cancelled or retried after timing out without changing its number', async ({ page }) => {
  let installed = false;
  let requests = 0;
  let release!: () => void;
  const hold = new Promise<void>(next => { release = next; });
  await page.route('**/rule-tapa/manifest.json', async route => { installed = true; await route.fallback(); });
  await page.route('**/rule-tapa/data/islands.json', async route => {
    if (++requests < 3) await hold;
    await route.fallback();
  });
  await page.clock.install();
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=rule-0026&branch=rv-tapa-islands');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const panel = page.locator('.variant-preview');
  const start = panel.getByRole('button', { name: 'Open in Kit', exact: true });
  await panel.locator('select').selectOption('73');
  try {
    await start.click();
    await expect.poll(() => requests).toBe(1);
    await panel.getByRole('button', { name: 'Cancel loading' }).click({ timeout: 5000 });
    await expect(start).toBeFocused();
    await expect(panel.getByRole('alert')).toHaveCount(0);
    await start.click();
    await expect.poll(() => requests).toBe(2);
    await page.clock.fastForward(31_000);
    await expect(panel.getByRole('alert')).toContainText('too long');
    await expect(panel.locator('select')).toHaveValue('73');
    await expect(page.locator('.rule-workspace')).toHaveCount(0);
    await start.click();
    await expect(page.locator('.rule-workspace-bar strong')).toContainText('#73');
  } finally {
    release();
  }
});

test('the installed collection edits multi-run clues and checks a hand-drawn answer in Kit', async ({ page }, info) => {
  const puzzle = { topo: 'square', size: 3, h: 3, w: 3, clues: [[4, [5]], [6, [1]], [7, [1, 1]], [8, [1]]],
    items: [], params: [], m: 'shade' };
  let installed = false;
  await page.route('**/rule-tapa/manifest.json', async route => { installed = true; await route.fallback(); });
  await page.route('**/rule-tapa/data/tapa.json', route => route.fulfill({ json: Array(100).fill(puzzle) }));
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=tapa-tapa');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const cell = async (row: number, col: number) => {
    const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
    const box = (await grid.boundingBox())!;
    const x = box.x + (col + 0.5) * box.width / 3, y = box.y + (row + 0.5) * box.height / 3;
    if (info.project.use.hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
  const verify = async (expected: string) => {
    await button(expected === 'possible' ? 'Check progress' : 'Submit answer').click();
    await expect(page.locator('.rule-board-tools [role=status]')).toHaveAttribute('data-result', expected);
  };
  const example = page.locator('.rule-builtin').getByRole('combobox', { name: 'Example number' });
  await example.selectOption('2');
  await button('Play example').click();
  await expect(page.locator('.rule-workspace-bar strong')).toContainText('#2');
  await expect(page.locator('iframe.program-board')).toHaveCount(0);
  const hints = page.locator('#puzzle-canvas .ring-hints');
  await expect(hints.locator('text')).toHaveCount(5);
  await verify('possible');
  await cell(1, 1); // A white clue stays white.
  await verify('incorrect');
  for (const [r, c] of [[0, 0], [0, 1], [0, 2], [1, 0], [1, 2]]) await cell(r, c);
  await verify('correct');

  await button('Editor').click();
  await cell(2, 1);
  const field = page.getByRole('textbox', { name: 'Shaded runs around this cell' });
  await expect(field).toHaveValue('1,1');
  await field.fill('5,5');
  await button('Apply clue Shaded runs around this cell').click();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await field.fill('1,1,1,1');
  await button('Apply clue Shaded runs around this cell').click();
  await expect(hints.locator('g[aria-label="1,1,1,1"] text')).toHaveCount(4);
  await button('Player').click();
  await verify('incorrect');
  await button('Undo').click();
  await verify('correct');
  await button('Back to rules').click();
  await example.selectOption('1');
  await button('Play example').click();
  await verify('incorrect');
  await button('Back to rules').click();
  await example.selectOption('2');
  await button('Play example').click();
  await verify('correct');
});

test('the tree ignores late examples and lets the user retry an unreadable collection', async ({ page }) => {
  let installed = false, requests = 0;
  await page.route('**/rule-tapa/manifest.json', async route => { installed = true; await route.fallback(); });
  let release!: () => void;
  const hold = new Promise<void>(r => { release = r; });
  await page.route('**/rule-tapa/data/islands.json', async route => {
    const request = ++requests;
    if (request === 1) await hold;
    if (request === 2) await route.fulfill({ json: [] });
    else await route.fallback();
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=rule-0026&branch=rv-tapa-islands');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
  const panel = page.locator('.variant-preview');
  const start = panel.getByRole('button', { name: 'Open in Kit', exact: true });
  await start.click();
  await expect.poll(() => requests).toBe(1);
  await panel.locator('select').selectOption('100');
  release();
  await start.click();
  await expect(panel.getByRole('alert')).toHaveText('Unable to open this example. Try again.');
  await expect(page.locator('.rule-workspace')).toHaveCount(0);
  await start.click();
  await expect(page.locator('.rule-workspace-bar strong')).toContainText('#100');
  await page.getByRole('button', { name: 'Back to rules', exact: true }).click();
  const nodes = page.locator('.variant-nodes');
  await nodes.getByRole('button', { name: 'Tapa Mine', exact: true }).click();
  await expect(panel.locator('h3')).toHaveText('Tapa Mine');
  await expect(start).toBeVisible();
  await expect(panel.locator('select')).toHaveValue('1');
  await page.getByRole('button', { name: 'Expand all', exact: true }).click();
  await nodes.getByRole('button', { name: 'Hexa Tapa', exact: true }).click();
  await expect(panel.locator('h3')).toHaveText('Hexa Tapa');
  await expect(start).toBeVisible();
  await expect(panel.locator('button.btn-office-primary')).toBeVisible();
  await start.click();
  await expect(page.locator('.rule-workspace-bar strong')).toContainText('#1');
  await expect(page.locator('[data-face-mesh="hex-runs"] [data-face]')).toHaveCount(37);
  await expect(page.locator('iframe.program-board')).toHaveCount(0);
});
