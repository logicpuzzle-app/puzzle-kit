import { expect, test } from './fixtures';

for (const lang of ['ja', 'en']) {
  test('a blocked or missing clipboard leaves a selectable link and a working retry (' + lang + ')', async ({ page, isMobile }, info) => {
    const ja = lang === 'ja';
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(lang => {
      localStorage.setItem('puzzlekit-language', lang);
      Object.defineProperty(navigator, 'clipboard', { configurable: true,
        value: { writeText: async () => { throw new DOMException('Blocked', 'NotAllowedError'); } } });
      document.execCommand = () => { throw new Error('Unexpected legacy clipboard access'); };
    }, lang);
    await page.goto('/master');
    const share = page.getByTitle(ja ? 'URLで共有' : 'Share URL', { exact: true });
    const dialog = page.getByRole('dialog', { name: ja ? 'URLをコピーできませんでした' : 'Could not copy the URL' });
    const field = page.getByRole('textbox', { name: ja ? '共有URL' : 'Share URL', exact: true });
    const retry = page.getByRole('button', { name: ja ? '再コピー' : 'Copy again', exact: true });
    const close = page.getByRole('button', { name: ja ? '閉じる' : 'Close', exact: true });
    for (const mode of ['denied', 'absent']) {
      if (mode === 'absent') await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
      });
      if (isMobile) await share.tap(); else await share.click();
      await expect(dialog).toBeVisible();
      await expect(field).toBeFocused();
      const url = await field.inputValue();
      expect(new URL(url).searchParams.has('p')).toBe(true);
      expect(await field.evaluate((a: HTMLTextAreaElement) =>
        a.readOnly && a.selectionStart === 0 && a.selectionEnd === a.value.length)).toBe(true);
      await expect(field).toBeInViewport({ ratio: 1 });
      await expect(retry).toBeInViewport({ ratio: 1 });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images).filter(i => i.getClientRects().length).map(i => i.decode()));
      });
      if (mode === 'denied') {
        await page.screenshot({ path: info.outputPath('share-manual.png') });
        await page.evaluate(() => {
          Object.defineProperty(navigator, 'clipboard', { configurable: true,
            value: { writeText: async (text: string) => { document.documentElement.dataset.testCopy = text; } } });
        });
        if (isMobile) await retry.tap(); else await retry.click();
        await expect(page.getByRole('dialog')).toHaveAccessibleName(ja ? 'URLをコピーしました' : 'URL copied');
        await expect(page.locator('html')).toHaveAttribute('data-test-copy', url);
        await page.screenshot({ path: info.outputPath('share-retry.png') });
        await page.keyboard.press('Escape');
      } else {
        await retry.click();
        await expect(dialog).toBeVisible();
        await expect(field).toHaveValue(url);
        await dialog.locator('button').and(close).click();
      }
      await expect(field).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });
}
