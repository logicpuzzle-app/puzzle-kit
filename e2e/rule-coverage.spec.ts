import { readFileSync } from 'node:fs';
import { expect, test } from './fixtures';

test('the gaps report combines a program requirement with search and links back to the matched entry', async ({ page }) => {
  const pack = JSON.parse(readFileSync(new URL('./fixtures/shading-set.json', import.meta.url), 'utf8'));
  const first = JSON.parse(readFileSync(new URL('./fixtures/saved-relation.json', import.meta.url), 'utf8'));
  const second = {
    ...first, name: 'Pair', enName: 'Pair', id: 'pair', recordId: 'rule-9955',
    editor: { tools: ['pair-code'], profile: { topology: 'paired-square' } },
    player: { layers: ['shade', 'border'] },
    solver: { genre: 'pair', constraints: [
      { type: 'tool', tool: 'pair-code' }, { type: 'output', layer: 'shade' },
      { type: 'output', layer: 'border' }, { type: 'relation', operator: 'fixture::Pair' },
    ] },
  };
  let installed = false;
  await page.route('**/rule-engine/manifest.json', route => {
    installed = true;
    // The installed shading board provides the tools used by the older relation.
    const records = [pack.records[0], first, second].map(entry => ({ ...entry, examples: pack.records[0].examples }));
    return route.fulfill({ json: { ...pack, examples: records.length, records } });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=rule-9955');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  await page.getByRole('button', { name: 'Kit gaps', exact: true }).click();
  await page.getByRole('button', { name: /Embedded workspace/ }).click();
  const filter = page.getByRole('combobox', { name: 'Integration requirement' });
  await expect(filter.locator('option[value=layout]')).toHaveText('Board layout (1)');
  await expect(filter.locator('option[value=mapping]')).toHaveText('Other mappings (1)');
  await filter.selectOption('layout');
  const results = page.locator('.rule-report li');
  await expect(results).toHaveCount(1);
  await expect(results).toContainText('paired-square');
  await expect(results).toContainText('pair-code');
  await expect(results).toContainText('shade · border');
  await page.locator('.rule-gap-search input').fill('paired-square rule-9955');
  await filter.selectOption('mapping');
  await expect(results).toHaveCount(0);
  await filter.selectOption('layers');
  await results.getByRole('button', { name: 'Pair', exact: true }).click();
  await expect(page.locator('#rule-heading')).toHaveText('Pair');
  await page.locator('.rule-change-summary summary').click();
  await expect(page.locator('.rule-change-summary .rule-requirements')).toContainText('paired-square');
  await expect(page.locator('[data-source=kit]')).toHaveCount(0);
});

test('manual records retain their drawing formats and remain manual after filtering', async ({ page }) => {
  const rows = [
    { id: 'rule-9981', name: 'Line example', drawing: { writes: 'lines', targets: ['cell'] } },
    { id: 'rule-9982', name: 'No hint', drawing: undefined },
  ].map(({ id, name, drawing }) => ({
    id: null, recordId: id, source: 'database', ja: [], en: ['Draw a line.'], editor: null, player: null, solver: null,
    record: { id, name, drawing, source: 'puzsq-rules', schemaVersion: '0.7.0', ja: null,
      en: 'Draw a line.', corpusHash: 'b'.repeat(64), fetchedAt: '2026-01-01T00:00:00Z' },
  }));
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name: 'manual.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(rows)),
  });
  await expect(page.locator('.rule-db-status strong')).toHaveText('manual.json');
  await page.getByRole('button', { name: 'Kit gaps', exact: true }).click();
  const filter = page.getByRole('combobox', { name: 'Drawing type' });
  await filter.selectOption('unspecified');
  await expect(page.locator('.rule-report li')).toHaveCount(1);
  await expect(page.locator('.rule-report li')).toContainText('No hint');
  await filter.selectOption('lines');
  await page.locator('.rule-report').getByRole('button', { name: 'Line example' }).click();
  await expect(page.getByRole('button', { name: 'Open drawing board' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play example' })).toHaveCount(0);
});
