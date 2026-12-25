import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

test('returning from Kit gaps keeps Tapa, but choosing a listed rule survives reload', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.goto('/rules?rule=rule-0008');
  const catalog = page.locator('.rule-catalog');
  await expect(catalog).toHaveAttribute('aria-busy', 'false');
  const collection = page.locator('.rule-db-status button[aria-pressed]');
  test.skip(!process.env.RULE_KIT_FULL_QA && !await collection.count(), 'Requires the optional collection');
  await collection.click();
  const filter = page.locator('.rule-filters select').first();
  const heading = page.locator('#rule-heading');
  const view = () => new URL(page.url()).searchParams.get('view');
  await expect(filter).toHaveValue('tapa');
  const original = await heading.innerText();
  const gaps = page.getByRole('button', { name: 'Kit gaps', exact: true });
  await gaps.click();
  expect(view()).toBe('changes');
  await page.getByRole('button', { name: 'Back to rules', exact: true }).click();
  await expect(filter).toHaveValue('tapa');
  await expect(heading).toHaveText(original);
  expect(view()).toBe('tapa');

  await gaps.click();
  const entry = page.locator('.rule-report li').first();
  const button = entry.locator('button').first();
  const title = await button.innerText();
  const key = await entry.locator('div > code').first().innerText();
  await button.click();
  await expect(heading).toHaveText(title);
  await expect(filter).toHaveValue('all');
  expect(new URL(page.url()).searchParams.get('rule')).toBe(key);
  const chosen = page.url();
  await page.reload();
  await expect(catalog).toHaveAttribute('aria-busy', 'false');
  await expect(page).toHaveURL(chosen);
  await expect(heading).toHaveText(title);
  await expect(filter).toHaveValue('all');
  expect(view()).toBeNull();
});
