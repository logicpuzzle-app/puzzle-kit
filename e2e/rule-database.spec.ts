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
  await expect(page.getByText('nurikabe / sea', { exact: true })).toBeVisible();
  await expect(page.getByText('kakuro / outside-sum', { exact: true })).toBeVisible();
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

test('a text-only record opens a drawing board with manual review and no automatic result', async ({ page }) => {
  await open(page);
  const record = {
    id: 'rule-9999', name: 'Manual example', source: 'puzsq-rules', schemaVersion: '0.7.0', ja: null,
    en: 'Draw a line.\nLook at each cell.', corpusHash: 'a'.repeat(64), fetchedAt: '2026-01-01T00:00:00Z',
    drawing: { writes: 'lines', targets: ['cell'] },
  };
  const data = { id: null, recordId: record.id, source: 'database', record, ja: [], en: record.en.split('\n'),
    editor: null, player: null, solver: null };
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'manual.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
  });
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
