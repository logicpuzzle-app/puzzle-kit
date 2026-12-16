import { expect, requireRulePack, test } from './fixtures';
import { readFileSync } from 'node:fs';

requireRulePack('engine');

const current = JSON.parse(readFileSync(new URL('./fixtures/shading-set.json', import.meta.url), 'utf8'));
const previous = JSON.parse(readFileSync(new URL('./fixtures/saved-relation.json', import.meta.url), 'utf8'));

test('only an installed previous set restores the original example and editor buttons', async ({ page }) => {
  const legacyOperator = 'example::CountAround';
  let registered = false;
  let installed = false;
  await page.route('**/rule-engine/manifest.json', route => {
    installed = true;
    const [row] = current.records;
    return route.fulfill({ json: { ...current, records: [{ ...row, legacyOperator: registered ? legacyOperator : undefined }] } });
  });
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=rule-9901');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');
  const example = page.getByRole('button', { name: /1 examples?$/ });
  const edit = page.getByRole('button', { name: 'Edit constraints', exact: true });
  for (const enabled of [false, true, false]) {
    registered = enabled;
    const name = enabled ? 'registered.json' : 'ordinary.json';
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({
      name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({
        ...previous, legacyOperator, examples: { base: 88, variants: 7 },
      })),
    });
    await expect(page.locator('.rule-db-status strong')).toHaveText(name);
    await expect(page.locator('.rule-results li')).toHaveCount(1);
    await expect(example).toHaveCount(Number(enabled));
    await expect(edit).toHaveCount(Number(enabled));
    await expect(page.getByRole('button', { name: 'Play example', exact: true })).toHaveCount(0);
  }
});
