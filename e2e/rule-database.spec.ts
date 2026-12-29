import { test, expect } from './fixtures';
import { presetSamples, standardSamples } from './fixtures/native-samples';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const shading = JSON.parse(readFileSync(new URL('./fixtures/shading-set.json', import.meta.url), 'utf8'));

async function open(page: Page, rule = 'rule-0008') {
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=' + rule);
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  if (process.env.RULE_KIT_REQUIRE_DB) {
    await expect(page.locator('.rule-db-status strong')).toHaveText('puzsq-rules');
    await expect(page.locator('.rule-db-error')).toHaveCount(0);
  }
}

test('rule database opens a native board, returns to the list and reports tool gaps', async ({ page }) => {
  await open(page);
  await expect(page.locator('#rule-heading')).toBeVisible();
  await expect(page.locator('.rule-index')).toContainText('rule-0008');
  await page.getByRole('button', { name: 'Play example', exact: true }).click();
  await expect(page.locator('#puzzle-canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Back to rules', exact: true }).click();
  await page.getByRole('button', { name: 'Kit gaps', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Required changes in Puzzle Kit' })).toBeVisible();
  await expect(page.getByText('nurikabe / sea', { exact: true })).toHaveCount(0);
  await expect(page.getByText('kakuro / outside-sum', { exact: true })).toHaveCount(0);
  if (process.env.RULE_KIT_FULL_QA) {
    await expect(page.locator('.rule-report')).toContainText('Another 0 run in the embedded workspace.');
    await expect(page.locator('.rule-gap-tabs button').filter({ hasText: /Embedded workspace/ })).toHaveCount(0);
  }
  const search = page.locator('.rule-gap-search input');
  if (await search.count()) {
    // Manual entries can cite this rule. Check the listed rule's own key.
    const keys = page.locator('.rule-report li > div:has(> button) > code');
    await expect(keys.first()).toBeAttached();
    await search.fill('rule-0008');
    await expect(keys.filter({ hasText: /^rule-0008$/ })).toHaveCount(0);
    await search.fill('no-such-rule-or-tool-0008');
    await expect(page.locator('.rule-report li')).toHaveCount(0);
  } else {
    await expect(page.locator('.rule-report')).toContainText('No outstanding items among the loaded entries.');
    await expect(page.locator('.rule-gap-tabs button')).toHaveCount(0);
  }
});

test('no preset needs another solver when optional packs are absent', async ({ page, context }) => {
  await context.route('**/rule-{engine,tapa}/manifest.json', route => route.fulfill({ status: 404 }));
  await context.route('**/rule-catalog.json', route => route.fulfill({ status: 404 }));
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=rule-0008');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.getByRole('button', { name: 'Kit gaps', exact: true }).click();
  const n = standardSamples.length;
  await expect(page.locator('.rule-report')).toContainText(`support ${n} of ${n} entries. ${n} have a solver here.`);
  await expect(page.locator('.rule-report')).toContainText('No outstanding items among the loaded entries.');
  await expect(page.locator('.rule-gap-search')).toHaveCount(0);
});

test('invalid data cannot replace the current catalog', async ({ page }) => {
  await open(page);
  const original = await page.locator('#rule-heading').innerText();
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('[{"name":"fake"}]'),
  });
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.locator('#rule-heading')).toHaveText(original);
});

test('optional runtime edits, validates and runs a renamed constraint set', async ({ page }) => {
  await open(page);
  test.skip(await page.locator('[data-source=program]').count() === 0, 'Requires an installed runtime');
  await page.getByRole('button', { name: /[0-9]+ examples$/ }).click();
  const frame = page.frameLocator('iframe.program-board');
  await expect(frame.locator('#answer-mode')).toHaveAttribute('aria-pressed', 'true');
  await frame.locator('#evaluation-mode').click();
  await frame.locator('#analyze').click();
  await expect(frame.locator('#evaluation-result')).toContainText('唯一解');
  await page.getByRole('button', { name: 'Edit constraints', exact: true }).click();
  await page.getByLabel('Set name', { exact: true }).fill('Another <set>');
  await page.getByLabel('Minimum').fill('0');
  await page.getByLabel('Maximum').fill('0');
  await page.getByRole('button', { name: 'Add condition' }).click();
  await expect(page.locator('.program-members li')).toHaveCount(9);
  await page.getByRole('button', { name: 'Save locally', exact: true }).click();
  await expect(page.getByText('Set saved on this device.')).toBeVisible();
  await page.getByRole('button', { name: 'Apply to board', exact: true }).click();
  await expect(page.locator('.program-name')).toHaveText('Another <set>');
  await page.getByRole('button', { name: 'Edit constraints', exact: true }).click();
  await expect(frame.locator('h1')).toHaveText('Another <set>');
  await frame.locator('#evaluation-mode').click();
  await frame.locator('#analyze').click();
  await expect(frame.locator('#evaluation-result')).toContainText('解がありません');
  await page.getByRole('button', { name: 'Back to rules', exact: true }).click();
  await expect(page.locator('#rule-heading')).toBeVisible();
});

async function importManual(page: Page, name = 'Manual example') {
  const record = {
    id: 'rule-9999', name, source: 'puzsq-rules', schemaVersion: '0.7.0', ja: null,
    en: 'Draw a line.\nLook at each cell.', corpusHash: 'a'.repeat(64), fetchedAt: '2026-01-01T00:00:00Z',
    drawing: { writes: 'lines', targets: ['cell'] },
  };
  const data = { id: null, recordId: record.id, source: 'database', record, ja: [], en: record.en.split('\n'),
    editor: null, player: null, solver: null };
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'manual.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
  });
  await expect(page.locator('#rule-heading')).toHaveText(name);
}

test('browse rule results with the keyboard until a rule is opened', async ({ page }) => {
  await open(page);
  const toggle = page.locator('.rule-index-toggle');
  const narrow = await toggle.isVisible();
  if (narrow) await toggle.click();
  const buttons = page.locator('.rule-results button');
  const current = page.locator('.rule-results button[aria-current=true]');
  await current.focus();
  const last = (await buttons.count()) - 1;
  for (const [key, index] of [['Home', 0], ['ArrowDown', 1], ['End', last], ['ArrowUp', last - 1]] as const) {
    await page.keyboard.press(key);
    await expect(buttons.nth(index)).toBeVisible();
    await expect(buttons.nth(index)).toBeFocused();
    await expect(buttons.nth(index)).toHaveAttribute('aria-current', 'true');
  }
  const url = page.url();
  await page.keyboard.press('Enter');
  await expect(page.locator('#rule-heading')).toBeVisible();
  await expect(page).toHaveURL(url);
  if (narrow) {
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(current).toBeVisible();
  }
  await expect(buttons.nth(last - 1)).toHaveAttribute('aria-current', 'true');
});

test('clearing a search keeps the chosen rule in view and focus in the search field', async ({ page }) => {
  await open(page);
  const toggle = page.locator('.rule-index-toggle');
  if (await toggle.isVisible()) await toggle.click();
  const results = page.locator('.rule-results button');
  const field = page.locator('.rule-filters input[type=search]');
  const size = await results.count();
  await page.locator('.rule-results button[aria-current=true]').focus();
  await page.keyboard.press('End');
  await expect(results.last()).toHaveAttribute('aria-current', 'true');
  const url = page.url();
  const key = new URL(url).searchParams.get('rule')!;
  for (const clear of ['delete', 'button']) {
    await field.fill(key);
    await expect(results).toHaveCount(1);
    await expect(results).toHaveAttribute('aria-current', 'true');
    if (clear === 'delete') await field.fill('');
    else await page.locator('.rule-count button').click();
    await expect(results).toHaveCount(size);
    await expect(results.last()).toHaveAttribute('aria-current', 'true');
    await expect(results.last()).toBeInViewport({ ratio: 0.95 });
    await expect(field).toBeFocused();
    await expect(page).toHaveURL(url);
  }
});

test('clearing an empty result returns focus to the visible search control', async ({ page }) => {
  await open(page);
  const toggle = page.locator('.rule-index-toggle');
  const field = page.locator('.rule-filters input[type=search]');
  const narrow = await toggle.isVisible();
  if (narrow) await toggle.click();
  await field.fill('no-such-rule-in-the-installed-catalog');
  await expect(page.locator('.rule-results li')).toHaveCount(0);
  if (narrow) await toggle.click();
  await page.locator('.rule-empty button').click();
  await expect(page.locator('#rule-heading')).toBeVisible();
  await expect(narrow ? toggle : field).toBeFocused();
  if (narrow) await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

test('search follows the current language and contents of a replacement file', async ({ page }) => {
  await open(page);
  const field = page.locator('.rule-filters input[type=search]');
  const hits = page.locator('.rule-results li');
  const search = async (text: string, count: number) => {
    if (!await field.isVisible()) await page.locator('.rule-index-toggle').click();
    await field.fill(text);
    await expect(hits).toHaveCount(count);
  };
  await importManual(page, 'Orchid');
  await search('ＯＲＣＨＩＤ　executable', 1);
  await expect(hits.locator('button span')).toHaveText('Orchid');
  await page.locator('.rule-db-bar button[lang=ja]').click();
  await expect(hits).toHaveCount(0);
  await search('Orchid 制約の定義', 1);
  await importManual(page, 'Mint');
  await search('Orchid', 0);
  await search('みんと', 0);
  await field.press('Enter');
  await expect(field).toBeFocused();
  await search('Ｍｉｎｔ　rule-9999', 1);
  await expect(hits.locator('button span')).toHaveText('Mint');
  await field.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  await expect(field).toBeFocused();
  await field.press('Enter');
  const heading = page.locator('#rule-heading');
  await expect(heading).toHaveText('Mint');
  await expect(heading).toBeVisible();
  const toggle = page.locator('.rule-index-toggle');
  if (await toggle.isVisible()) {
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
  } else {
    await expect(field).toBeFocused();
  }
});

test('rule names and badges change language without losing the current result', async ({ page }) => {
  await open(page);
  const toggle = page.locator('.rule-index-toggle');
  if (await toggle.isVisible()) await toggle.click();
  const current = page.locator('.rule-results button[aria-current=true]');
  const badges = page.locator('.rule-results small');
  const url = page.url();
  await expect(current.locator('span')).toHaveText('Nurikabe');
  if (process.env.RULE_KIT_FULL_QA) {
    await expect(current.locator('small')).toHaveText(/\d+ variants/);
    // Every executable entry in the full catalog now runs in the built-in workspace.
    await expect(badges.filter({ hasText: /^Puzzle Kit$/ }).first()).toBeAttached();
    await expect(badges.filter({ hasText: /^Set$/ })).toHaveCount(0);
  }
  await page.locator('.rule-db-bar button[lang=ja]').click();
  await expect(current.locator('span')).toHaveText('ぬりかべ');
  if (process.env.RULE_KIT_FULL_QA) {
    await expect(current.locator('small')).toHaveText(/派生 \d+件/);
    await expect(badges.filter({ hasText: /^Puzzle Kit$/ }).first()).toBeAttached();
    await expect(badges.filter({ hasText: /^制約セット$/ })).toHaveCount(0);
  }
  await expect(badges.filter({ hasText: /^Set$/ })).toHaveCount(0);
  await page.locator('.rule-db-bar button[lang=en]').click();
  await expect(current.locator('span')).toHaveText('Nurikabe');
  await expect(page).toHaveURL(url);
});

test('a new import closes the previous variant form even with the same filename, record and hash', async ({ page }) => {
  await open(page);
  await importManual(page);
  await page.locator('.variant-head button[aria-expanded=false]').click();
  await page.getByRole('button', { name: 'Add variant', exact: true }).click();
  const name = page.getByLabel('Variant name', { exact: true });
  await name.fill('Previous file draft');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'manual.json', mimeType: 'application/json', buffer: Buffer.from('invalid'),
  });
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(name).toHaveValue('Previous file draft');
  await importManual(page, 'New example');
  await expect(page.locator('.variant-form')).toHaveCount(0);
  await expect(page.locator('.variant-head button[aria-expanded]')).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('button', { name: 'Add variant', exact: true }).click();
  await expect(name).toHaveValue('');
});

test('a text-only record opens a drawing board with manual review and no automatic result', async ({ page }) => {
  await open(page);
  await importManual(page);
  await page.getByRole('button', { name: 'Open drawing board', exact: true }).click();
  await expect(page.locator('#puzzle-canvas')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cell lines', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.manual-review summary').click();
  await page.getByLabel('Draw a line.').check();
  await expect(page.locator('.manual-review summary')).toContainText('1 / 2');
  await page.locator('.manual-review').getByText('Look at each cell.', { exact: true }).click();
  await expect(page.getByLabel('Look at each cell.')).toBeChecked();
  await expect(page.locator('.manual-review summary')).toContainText('2 / 2');
  await page.getByRole('button', { name: 'Shade', exact: true }).click();
  await page.locator('#puzzle-canvas').click();
  await expect(page.locator('.manual-review summary')).toContainText('0 / 2');
  await page.getByRole('button', { name: 'Back to rules', exact: true }).click();
  await expect(page.locator('#rule-heading')).toHaveText('Manual example');
  await importManual(page, 'New example');
  await page.getByRole('button', { name: 'Open drawing board', exact: true }).click();
  await expect(page.locator('.rule-workspace-bar strong')).toHaveText('New example');
  await expect(page.getByRole('button', { name: 'Cell lines', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('an installed data-only set can edit its clues and solve its example', async ({ page }) => {
  await open(page, 'rule-0026');
  test.skip(await page.locator('[data-source=program]').count() === 0, 'Requires an installed runtime');
  await expect(page.locator('#rule-heading')).toHaveText('Tapa');
  await page.getByRole('button', { name: /[0-9]+ examples$/ }).click();
  const frame = page.frameLocator('iframe.program-board');
  await expect(frame.locator('#answer-mode')).toHaveAttribute('aria-pressed', 'true');
  await frame.locator('#problem-mode').click();
  await expect(frame.locator('[data-series="ring-runs"] input').first()).toBeVisible();
  await frame.locator('#evaluation-mode').click();
  await frame.locator('#analyze').click();
  await expect(frame.locator('#evaluation-result')).toContainText('唯一解');
});

// Each example gets a fresh context, worker and failure report. In particular,
// a slow load cannot consume the timeout for 23 unrelated programs.
const nativeSamples = process.env.RULE_KIT_FULL_QA ? presetSamples : ['rule-0026'];

for (const rule of nativeSamples) {
  test('the Kit editor solves native samples using only the installed constraint program ' + rule, async ({ page }) => {
    await open(page, rule);
    if (!process.env.RULE_KIT_FULL_QA) {
      test.skip(await page.locator('[data-source=program]').count() === 0, 'Requires an installed runtime');
    }
    await expect(page.locator('[data-source=kit]')).toContainText('rule-engine');
    await page.getByRole('button', { name: 'Play example', exact: true }).click();
    await page.locator('.rule-workspace-bar').getByRole('button', { name: 'Editor', exact: true }).click();
    const worker = page.waitForEvent('worker', w => new URL(w.url()).pathname === '/rule-engine/js/solver.worker.js');
    await page.getByRole('button', { name: 'Solve', exact: true }).first().click();
    await worker;
    await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
    await expect(page.locator('#puzzle-canvas [class*="solver"] *').first()).toBeAttached();
    await expect(page.locator('iframe.program-board')).toHaveCount(0);
    await page.getByRole('button', { name: 'Exit', exact: true }).first().click();
    await expect(page.locator('#puzzle-canvas [class*="solver"] *')).toHaveCount(0);
  });
}

test('an unresolved rule does not open an unrelated editor or a shared implementation', async ({ page }) => {
  await open(page, 'custom');
  await expect(page.getByText('The requested rule is unavailable in this catalog.')).toBeVisible();
  await expect(page.locator('#rule-heading')).toHaveCount(0);
  await expect(page.locator('.rule-results [aria-current=true]')).toHaveCount(0);
  const toggle = page.locator('.rule-index-toggle');
  if (await toggle.isVisible()) await toggle.click();
  const first = page.locator('.rule-results button').first();
  await expect(first).toHaveAttribute('tabindex', '0');
  await first.click();
  await expect(page.locator('#rule-heading')).toBeVisible();
  await expect(page).not.toHaveURL(/rule=custom/);
});

test('a named shading set opens the Kit board and checks actual edits without a preset', async ({ page }, info) => {
  let installed = false;
  await page.route('**/rule-engine/manifest.json', async route => {
    installed = true;
    await route.fulfill({ json: shading });
  });
  // Exercise the real local worker. Neither an external DB nor its examples are required.
  await open(page, shading.records[0].recordId);
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  const tool = page.locator('[data-source=kit] [data-tool=neighbor-count]');
  await tool.click();
  await expect(page.locator('[data-source=engine] .is-linked')).toHaveCount(2);
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  await button('Play example').click();
  const grid = page.locator('.topology-grid-lines, .square-grid-lines').first();
  await expect(grid).toBeVisible();
  await expect(page.locator('iframe.program-board')).toHaveCount(0);
  await expect(page.getByText('No preset selected', { exact: true })).toHaveCount(0);
  const mark = async (row: number, col: number) => {
    const box = (await grid.boundingBox())!;
    const x = box.x + (col + .5) * box.width / 3, y = box.y + (row + .5) * box.height / 3;
    if (info.project.use.hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
  const status = page.locator('.rule-board-tools [role=status]');
  const check = async (action: string, result: string) => {
    await button(action).click();
    await expect(status).toHaveAttribute('data-result', result);
  };
  await check('Check progress', 'possible');
  await button('White').click();
  await mark(0, 0);
  await expect(status).not.toHaveAttribute('data-result', 'possible');
  await check('Check progress', 'conflict');
  await button('Undo').click();
  await check('Submit answer', 'incorrect');
  await button('Black').click();
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    if (r !== 1 || c !== 1) await mark(r, c);
  }
  await check('Submit answer', 'correct');

  // The two actions share an ink color. Overwriting a fill with a dot
  // commits a white cell, so the eight-neighbor clue can no longer be met.
  const dot = page.locator('#puzzle-canvas .surface-layer-answer circle');
  await button('White').click();
  await mark(0, 0);
  await expect(dot).toHaveCount(1);
  await check('Check progress', 'conflict');
  await button('Undo').click();
  await expect(dot).toHaveCount(0);
  await check('Submit answer', 'correct');
  await button('Redo').click();
  await expect(dot).toHaveCount(1);
  await check('Check progress', 'conflict');
  await button('Black').click();
  await mark(0, 0);
  await expect(dot).toHaveCount(0);
  await check('Submit answer', 'correct');

  await button('Editor').click();
  await mark(0, 0);
  await page.locator('.rule-board-tools').getByRole('button', { name: '?', exact: true }).click();
  await expect(page.locator('#puzzle-canvas text').filter({ hasText: /^\?$/ }).first()).toBeVisible();
  await button('Player').click();
  await check('Submit answer', 'incorrect');
  await button('Back to rules').click();
  await page.locator('.rule-builtin button').first().click();
  await expect(grid).toBeVisible();
  await expect(page.locator('#puzzle-canvas text').filter({ hasText: /^8$/ })).toHaveCount(0);
});

if (process.env.RULE_KIT_HOSTING) {
  test('a published catalog reloads without a development API and preserves the current file on failure', async ({ page }) => {
    const paths: string[] = [];
    page.on('request', request => paths.push(new URL(request.url()).pathname));
    const route = '**/rule-catalog.json';
    const reload = page.getByRole('button', { name: 'Reload', exact: true });
    await open(page);
    const original = await page.locator('#rule-heading').innerText();
    await importManual(page);
    await page.route(route, request => request.fulfill({ json: [] }));
    await reload.click();
    await expect(page.getByRole('alert')).toContainText('The published rules could not be loaded');
    await expect(page.locator('#rule-heading')).toHaveText('Manual example');
    await page.unroute(route);
    await reload.click();
    await expect(page.locator('.rule-db-status strong')).toHaveText('puzsq-rules');
    await expect(page.locator('#rule-heading')).toHaveText(original);
    await expect(page.locator('.rule-db-error')).toHaveCount(0);
    expect(paths.filter(path => path === '/rule-catalog.json').length).toBeGreaterThanOrEqual(3);
    expect(paths).not.toContain('/api/rules');
  });

  test('installed boards remain available if the first catalog request fails', async ({ page }) => {
    const route = '**/rule-catalog.json';
    await page.route(route, request => request.fulfill({ status: 503, body: 'temporarily unavailable' }));
    await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
    await page.goto('/rules/?rule=rule-0008');
    await expect(page.getByRole('alert')).toContainText('The published rules could not be loaded');
    await expect(page.locator('[data-source=record]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Play example', exact: true }).click();
    await expect(page.locator('#puzzle-canvas')).toBeVisible();
    await page.getByRole('button', { name: 'Back to rules', exact: true }).click();
    await page.unroute(route);
    await page.getByRole('button', { name: 'Reload', exact: true }).click();
    await expect(page.locator('[data-source=record]')).toBeVisible();
    await expect(page.locator('.rule-db-error')).toHaveCount(0);
  });
}
