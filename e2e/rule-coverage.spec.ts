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
  // This fixture needs an embedded workspace even after the real catalog has no such entries.
  const selected = page.locator('.rule-results button[aria-current=true]');
  const url = page.url();
  await expect(selected.locator('code')).toContainText('rule-9955');
  await expect(selected.locator('small')).toHaveText('Set');
  await page.locator('.rule-db-bar button[lang=ja]').click();
  await expect(selected.locator('small')).toHaveText('制約セット');
  await expect(selected.locator('code')).toContainText('rule-9955');
  await expect(page).toHaveURL(url);
  await page.locator('.rule-db-bar button[lang=en]').click();
  await expect(selected.locator('small')).toHaveText('Set');
  await expect(page).toHaveURL(url);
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

test('exact source comparisons keep drawings manual and open the referenced line in its own language', async ({ page }) => {
  const pack = JSON.parse(readFileSync(new URL('./fixtures/shading-set.json', import.meta.url), 'utf8'));
  const sample = pack.records[0];
  const meta = { source: 'puzsq-rules', schemaVersion: '0.7.0', corpusHash: 'b'.repeat(64),
    fetchedAt: '2026-01-01T00:00:00Z' };
  const reference = (id: string, ref: string) => ({
    ...sample, recordId: id, id: id + '-source', enName: id, solver: { ...sample.solver, genre: id + '-source' },
    record: { ...meta, id, name: id, ja: '冒頭。\n数字のあるマスは白です。', en: 'Other line.',
      refs: { ja: [[], [ref]], en: [['/actions/0']] } },
  });
  const drawing = (id: string, name: string, ja: string, writes: string) => ({
    recordId: id, id: null, source: 'database', ja: [ja], en: [], editor: null, player: null, solver: null,
    record: { ...meta, id, name, ja, en: null, drawing: { writes, targets: ['cell'] } },
  });
  const rows = [reference('rule-9971', '/rules/0'), reference('rule-9972', '/tools/0'),
    drawing('rule-9973', 'Unlinked source', '数字のあるマスは白です。', 'shaded-cells'),
    drawing('rule-9974', 'No identical lines', '数字のあるマスは白です', 'lines')];
  let installed = false;
  await page.route('**/rule-engine/manifest.json', route => {
    installed = true;
    return route.fulfill({ json: pack });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  const load = (name: string, records: typeof rows) => page.locator('.rule-db-bar input[type=file]').setInputFiles({
    name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(records)),
  });
  await load('lines.json', rows);
  await expect(page.locator('.rule-db-status strong')).toHaveText('lines.json');
  await page.getByRole('button', { name: 'Kit gaps', exact: true }).click();
  await page.getByRole('button', { name: /Manual review/ }).click();
  const comparison = page.getByRole('combobox', { name: 'Source comparison' });
  await expect(comparison.locator('option[value=different]')).toHaveText('Same line, different references (1)');
  await comparison.selectOption('different');
  const filter = page.getByRole('combobox', { name: 'Drawing type' });
  await filter.selectOption('lines');
  await expect(page.locator('.rule-report li')).toHaveCount(0);
  await filter.selectOption('shaded-cells');
  await page.locator('.rule-gap-search input').fill('rule-9971');
  await expect(page.locator('.rule-report li > div:has(> button) > code')).toHaveText(['rule-9973']);
  await page.getByRole('button', { name: 'Unlinked source', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open drawing board' })).toBeVisible();
  const source = page.locator('.rule-comparisons');
  await source.locator('summary').click();
  await expect(source.locator('p code')).toHaveText(['whiteClues', 'neighbor-count']);
  await source.getByRole('button', { name: /rule-9971/ }).click();
  await expect(page.locator('[data-source=record] ol')).toHaveAttribute('lang', 'ja');
  await expect(page.locator('[data-source=record] [aria-pressed=true]')).toHaveText('数字のあるマスは白です。');
  await expect(page.locator('[data-source=program] .is-linked code')).toContainText('whiteClues');
  await page.getByRole('button', { name: 'Return to Unlinked source' }).click();
  await expect(page.locator('#rule-heading')).toHaveText('Unlinked source');
  await expect(page.locator('[data-source=program]')).toHaveCount(0);
  await load('manual-only.json', rows.slice(2));
  await expect(page.locator('.rule-db-status strong')).toHaveText('manual-only.json');
  await expect(page.locator('.rule-comparisons')).toHaveCount(0);
});
