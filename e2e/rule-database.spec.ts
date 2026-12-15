import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

async function open(page: Page, rule = 'rule-0008') {
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=' + rule);
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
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
  const search = page.locator('.rule-gap-search input');
  if (await page.locator('[data-kind=tool]').count()) {
    await search.fill('rule-0008');
    await expect(page.locator('.rule-report li')).toHaveCount(0);
  } else {
    await search.fill('kakuro');
    await expect(page.locator('.rule-report li')).toHaveCount(1);
    await expect(page.locator('.rule-report li')).toContainText('kakuro');
  }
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

test('the Kit editor solves native samples using only the installed constraint program', async ({ page }) => {
  test.setTimeout(180_000);
  const all = ['0003','0004','0005','0007','0008','0009','0010','0012','0014','0017','0018','0020',
    '0021','0022','0023','0026','0047','0062','0071','0154','0162','0182','0283','0515'];
  for (const n of process.env.RULE_KIT_FULL_QA ? all : ['0026']) {
    await open(page, 'rule-' + n);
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
  }
});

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
