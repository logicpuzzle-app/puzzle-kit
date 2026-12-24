import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { roomBranches } from './fixtures/room-branches';
import { ruleBoardFile } from './fixtures/rule-board';

requireRulePack('engine');

test('cancelling a file opened during startup restores the installed catalog', async ({ page }) => {
  const pack = roomBranches();
  const manifest = '**/rule-engine/manifest.json';
  let release!: () => void;
  const hold = new Promise<void>(next => { release = next; });
  let installed = false;
  let waiting = true;
  await page.route(manifest, async route => {
    installed = true;
    if (waiting) await hold;
    await route.fulfill({ json: pack });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  const catalog = page.locator('.rule-catalog');
  try {
    await page.goto('/rules?rule=' + pack.records[0].recordId);
    await expect.poll(async () => installed || (await catalog.getAttribute('aria-busy')) === 'false').toBeTruthy();
    test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
    await Promise.all([
      page.waitForRequest(manifest),
      page.locator('.rule-db-bar input[type=file]').setInputFiles({
        name: 'board.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(ruleBoardFile())),
      }),
    ]);
    waiting = false;
    await page.locator('.rule-db-status').getByRole('button', { name: 'Cancel loading' }).click();
    await expect(catalog).toHaveAttribute('aria-busy', 'false');
  } finally {
    release();
  }
  await expect(page.locator('.rule-builtin')).toBeVisible();
  await expect(page.locator('.rule-workspace')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a second file can replace a pending import without opening two workspaces', async ({ page }) => {
  const pack = roomBranches();
  const manifest = '**/rule-engine/manifest.json';
  let installed = false;
  await page.route(manifest, async route => {
    installed = true;
    await route.fulfill({ json: pack });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=' + pack.records[0].recordId);
  const catalog = page.locator('.rule-catalog');
  await expect(catalog).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  const load = (mode: 'play' | 'edit') => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: mode + '.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...ruleBoardFile(), mode })),
  });
  let release!: () => void;
  const hold = new Promise<void>(next => { release = next; });
  await page.route(manifest, async route => { await hold; await route.fallback(); }, { times: 1 });
  const workspace = page.locator('.rule-workspace-bar');
  try {
    await Promise.all([page.waitForRequest(manifest), load('play')]);
    await expect(catalog).toHaveJSProperty('inert', true, { timeout: 5000 });
    await expect(page.getByRole('button', { name: 'Open JSON' })).toBeEnabled();
    await load('edit');
    await expect(workspace.getByRole('button', { name: 'Editor' })).toHaveAttribute('aria-pressed', 'true');
  } finally {
    release();
  }
  await expect(workspace).toHaveCount(1);
  await expect(workspace).toContainText('Knight adjacency #2');
  await workspace.getByRole('button', { name: 'Back to rules' }).click();
  await expect(catalog).toHaveJSProperty('inert', false);
  await page.getByRole('button', { name: 'Resume imported board' }).click();
  await expect(workspace.getByRole('button', { name: 'Editor' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('reopening the same file checks for changed or unavailable installed rules', async ({ page }) => {
  const pack = roomBranches();
  const [record] = pack.records;
  let requests = 0;
  let available = true;
  await page.route('**/rule-engine/manifest.json', async route => {
    requests++;
    if (available) await route.fulfill({ json: pack });
    else await route.fulfill({ status: 503, body: 'unavailable' });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=' + record.recordId);
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!requests && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  const file = Buffer.from(JSON.stringify({ ...ruleBoardFile(), branch: null }));
  const open = () => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'same.json', mimeType: 'application/json', buffer: file,
  });
  const workspace = page.locator('.rule-workspace-bar');
  for (const name of ['Digits in rooms', 'Values in rooms']) {
    const previous = requests;
    record.enName = name;
    await open();
    await expect(workspace).toContainText(name);
    expect(requests).toBeGreaterThan(previous);
    await workspace.getByRole('button', { name: 'Back to rules' }).click();
  }
  available = false;
  await open();
  await expect(page.getByRole('alert').filter({ hasText: 'Cannot open this board' })).toBeVisible();
  await expect(workspace).toHaveCount(0);
  await page.getByRole('button', { name: 'Resume imported board' }).click();
  await expect(workspace).toContainText('Values in rooms');
});

test('a rule file restores the edited board, additional condition and player marks without replacing the catalog', async ({ page }) => {
  const pack = roomBranches();
  let installed = false;
  await page.route('**/rule-engine/manifest.json', async route => {
    installed = true;
    await route.fulfill({ json: pack });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=' + pack.records[0].recordId);
  const catalog = page.locator('.rule-catalog');
  await expect(catalog).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const load = (data: unknown) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'test.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
  });
  const file = ruleBoardFile();
  await load(file);
  const workspace = page.locator('.rule-workspace-bar');
  await expect(workspace).toContainText('Knight adjacency #2');
  await expect(workspace.getByRole('button', { name: 'Player' })).toHaveAttribute('aria-pressed', 'true');
  const marks = page.locator('#puzzle-canvas text');
  await expect(marks).toHaveText(['1', '2']);
  await page.locator('.manual-review summary').click();
  await expect(page.locator('.manual-review')).toContainText('knight');
  await page.locator('.manual-review summary').click();
  await button('Check progress').click();
  await expect(page.locator('.rule-board-tools [role=status]')).toHaveAttribute('data-result', 'possible');
  await button('Back to rules').click();
  await load({ ...file, branch: { ...file.branch, number: 4 } });
  await expect(page.getByRole('alert').filter({ hasText: 'Cannot open this board' })).toBeVisible();
  await expect(workspace).toHaveCount(0);
  await button('Resume imported board').click();
  await expect(marks).toHaveText(['1', '2']);
  await button('Back to rules').click();
  await load({ ...file, branch: null, mode: 'edit' });
  await expect(workspace.getByRole('button', { name: 'Editor' })).toHaveAttribute('aria-pressed', 'true');
  await expect(workspace).not.toContainText('Knight adjacency');
  await button('Back to rules').click();
  await load(pack.records);
  await expect(page.locator('.rule-db-status')).toContainText('test.json');
});

test('the downloaded board reopens after a reload in either mode with the same active condition', async ({ page }) => {
  const pack = roomBranches();
  let installed = false;
  await page.route('**/rule-engine/manifest.json', async route => {
    installed = true;
    await route.fulfill({ json: pack });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=' + pack.records[0].recordId + '&branch=rv-east');
  const ready = () => expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await ready();
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  await page.locator('.variant-preview').getByRole('button', { name: 'Open in Kit' }).click();
  const bar = page.locator('.rule-workspace-bar');
  const save = bar.getByRole('button', { name: 'Save with rules' });
  for (const mode of ['play', 'edit'] as const) {
    const tab = bar.getByRole('button', { name: mode === 'play' ? 'Player' : 'Editor' });
    await tab.click();
    const [download] = await Promise.all([page.waitForEvent('download'), save.click()]);
    expect(download.suggestedFilename()).toBe('rule-board.json');
    const buffer = await readFile(await download.path());
    const doc = JSON.parse(buffer.toString('utf8'));
    expect(doc.format).toBe('puzzle-kit/rule-board');
    expect(doc.mode).toBe(mode);
    expect(doc.constraints).toEqual(pack.records[0].solver.constraints);
    expect(doc.branch).toEqual({ condition: 'adjacent-knight', number: 3 });
    await page.reload();
    await ready();
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({
      name: 'renamed.json', mimeType: 'application/json', buffer,
    });
    await expect(tab).toHaveAttribute('aria-pressed', 'true');
    await expect(bar).toContainText('Knight adjacency #3');
    await expect(bar).toContainText('Imported');
    await expect(page.locator('iframe.program-board')).toHaveCount(0);
    await bar.getByRole('button', { name: 'Player' }).click();
    await page.getByRole('button', { name: 'Check progress' }).click();
    await expect(page.locator('.rule-board-tools [role=status]')).toHaveAttribute('data-result', 'possible');
  }
});
