import { test, expect } from './fixtures';
import { coloringSamples, entrySamples, presetSamples } from './fixtures/native-samples';

const samples = process.env.RULE_KIT_FULL_QA ? [...presetSamples, ...coloringSamples, ...entrySamples] :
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
