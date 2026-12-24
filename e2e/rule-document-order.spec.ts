import { expect, requireRulePack, test } from './fixtures';
import { readFileSync } from 'node:fs';

requireRulePack('engine');

const current = JSON.parse(readFileSync(new URL('./fixtures/shading-set.json', import.meta.url), 'utf8'));

test('a reordered file links the same sentences and members in both directions', async ({ page }) => {
  let installed = false;
  await page.route('**/rule-engine/manifest.json', route => {
    installed = true;
    return route.fulfill({ json: current });
  });
  await page.goto('/rules?rule=rule-9901');
  await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
  test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires an installed engine');

  const file = structuredClone(current.records[0]);
  file.solver.constraints.reverse();
  const sentences = page.locator('[data-source=engine] .rule-lines button');
  const members = page.locator('[data-source=program] .rule-element');
  const linked = page.locator('[data-source=program] .rule-element.is-linked');
  for (const name of ['reordered.json', 'without-refs.json']) {
    if (name === 'without-refs.json') delete file.constraintRefs;
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({
      name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)),
    });
    await expect(page.locator('.rule-db-status strong')).toHaveText(name);
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await sentences.first().click();
    await expect(linked).toHaveCount(2);
    await expect(linked.first()).toHaveAttribute('data-ref', '/constraints/4');
    await expect(linked.last()).toHaveAttribute('data-ref', '/constraints/5');
    await members.last().click();
    await expect(sentences.first()).toHaveClass(/is-linked/);
    await expect(page.locator('[data-source=engine] .rule-lines .is-linked')).toHaveCount(1);
    await members.first().click();
    await expect(sentences.first()).not.toHaveClass(/is-linked/);
    await expect(sentences.last()).toHaveClass(/is-linked/);
  }
});
