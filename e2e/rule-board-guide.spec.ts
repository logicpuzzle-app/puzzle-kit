import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

for (const { id, lang, count, sentence } of [
  { id: 'tapa-fractional', lang: 'ja', count: 6, sentence: 'どの正方形の頂点も黒マスだけで取り囲みません。' },
  { id: 'tapa-3dtapa', lang: 'en', count: 7, sentence: 'No 2×2 block in any coordinate plane may be entirely black.' },
]) {
  test('the board guide shows a repeated ' + lang + ' rule once and preserves both original links', async ({ page }) => {
    let installed = false;
    page.on('response', response => {
      if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true;
    });
    await page.addInitScript(language => localStorage.setItem('puzzlekit-language', language), lang);
    await page.goto('/rules?rule=' + id);
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
    const original = page.locator('[data-source="engine"] .rule-lines').getByText(sentence, { exact: true });
    await expect(original).toHaveCount(2);
    const refs = await original.evaluateAll(items => items.map(el => el.getAttribute('data-refs')!.split(' ')
      .filter(ref => ref.startsWith('/constraints/'))));
    expect(refs[0].length).toBeGreaterThan(0);
    expect(refs[1].length).toBeGreaterThan(0);
    expect(refs[0]).not.toEqual(refs[1]);

    await page.locator('.rule-builtin button.btn-office-primary').click();
    const guide = page.locator('.manual-review');
    await guide.locator('summary').click();
    await expect(guide.locator('ol')).toHaveAttribute('lang', lang);
    await expect(guide.locator('li')).toHaveCount(count - 1);
    const merged = guide.getByText(sentence, { exact: true });
    await expect(merged).toHaveCount(1);
    await expect(merged).toHaveAttribute('data-lines', '4 ' + count);
    await expect(merged).toHaveAttribute('data-refs', [...new Set(refs.flat())].join(' '));
    await expect(guide.locator('li').nth(4)).toHaveAttribute('value', '5');
    await page.getByRole('button', { name: lang === 'ja' ? '一覧に戻る' : 'Back to rules' }).click();
    await expect(original).toHaveCount(2);
  });
}
