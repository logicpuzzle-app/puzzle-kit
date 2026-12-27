import { test, expect } from './fixtures';
import { standardSamples } from './fixtures/native-samples';

const samples = process.env.RULE_KIT_FULL_QA ? standardSamples :
  ['rule-0007', 'rule-0021', 'rule-0022', 'rule-0026', 'rule-0030', 'rule-0033', 'rule-0072', 'aquapelago', 'rule-0059', 'rule-0070'];

for (const rule of samples) {
  test('solver-kit solves the local example without packs ' + rule, async ({ page, context }) => {
    await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
    await context.route('**/rule-{engine,tapa}/manifest.json', route => route.fulfill({ status: 404 }));
    await context.route('**/rule-catalog.json', route => route.fulfill({ status: 404 }));
    const urls: URL[] = [];
    context.on('request', request => urls.push(new URL(request.url())));
    await page.goto('/rules?rule=' + rule);
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await expect(page.locator('[data-source=kit]')).toContainText('solver-kit');
    await page.getByRole('button', { name: 'Play example', exact: true }).click();
    await page.locator('.rule-workspace-bar').getByRole('button', { name: 'Editor', exact: true }).click();
    expect(urls.some(url => url.pathname.startsWith('/solver-kit/'))).toBe(false);
    await page.getByRole('button', { name: 'Solve', exact: true }).first().click();
    await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
    const overlay = page.locator('#puzzle-canvas .solver-layer');
    await expect(overlay).toBeVisible();
    await expect(overlay.locator('line, path, text, circle, rect, polygon').first()).toBeAttached();
    const wasm = urls.filter(url => url.pathname.endsWith('.wasm'));
    expect(wasm.some(url => url.pathname.startsWith('/solver-kit/'))).toBe(true);
    expect(wasm.filter(url => url.pathname.startsWith('/rule-'))).toEqual([]);
    expect(urls.some(url => url.hostname === 'puzz.link')).toBe(false);
    await page.getByRole('button', { name: 'Exit', exact: true }).first().click();
    await expect(overlay).toHaveCount(0);
  });
}

test('solver-kit offers a timed retry without inventing partial marks or repeating automatically', async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.clock.install();
  await page.addInitScript(() => localStorage.setItem('puzzlekit-language', 'en'));
  await page.route('**/solver-kit/sdk/v1/index.js', async route => {
    await pending;
    await route.fallback();
  });
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const retry = button('Retry for up to 2 minutes');
  const mode = page.getByText('Retrying for up to 2 minutes', { exact: true }).first();
  try {
    await page.goto('/rules/?source=presets&rule=water-walk');
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await button('Play example').click();
    await button('Editor').click();
    const load = page.waitForRequest('**/solver-kit/sdk/v1/index.js');
    await button('Solve').click();
    await load;
    await page.clock.fastForward(31_000);
    await expect(retry).toBeVisible();
    await expect(page.getByText('No answer confirmed yet', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Partial Result', { exact: true })).toHaveCount(0);
    await expect(page.locator('.solver-layer')).toHaveCount(0);
    await page.clock.fastForward(121_000);
    await expect(retry).toBeVisible();
    await retry.click();
    await expect(mode).toBeVisible();
    await page.clock.fastForward(60_000);
    await expect(mode).toBeVisible();
    await page.clock.fastForward(61_000);
    await expect(retry).toBeVisible();
    await expect(page.getByText('120000ms', { exact: true }).first()).toBeVisible();
    await retry.click();
    await expect(mode).toBeVisible();
    release();
    await expect(page.getByText('Solved', { exact: true }).first()).toBeVisible();
    // An individual vertical SVG line has a zero-width bounding box.
    await expect(page.locator('.solver-layer')).toBeVisible();
    await expect(page.locator('.solver-layer line')).toHaveCount(16);
    await expect(retry).toHaveCount(0);
    await button('Exit').click();
    await expect(page.locator('.solver-layer')).toHaveCount(0);
  } finally {
    release();
  }
});
