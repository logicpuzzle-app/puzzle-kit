import { expect, test } from './fixtures';
import { point } from './canvas-point';
import type { Locator } from '@playwright/test';

for (const lang of ['ja', 'en']) {
  test('a rejected trial cell stays absent through undo, redo and rejecting all (' + lang + ')', async ({ page, isMobile }, info) => {
    const ja = lang === 'ja';
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const activate = async (control: Locator) => {
      if (isMobile) await control.tap(); else await control.click();
    };
    await page.addInitScript(lang => localStorage.setItem('puzzlekit-language', lang), lang);
    await page.goto('/play');
    await activate(button(ja ? 'URLからインポート' : 'Import from URL'));
    const field = page.getByPlaceholder(/puzz\.link/);
    await field.fill('https://puzz.link/p?nurikabe/5/5/g5k2o1k3g');
    await activate(page.locator('form').filter({ has: field }).getByRole('button', {
      name: ja ? 'インポート' : 'Import', exact: true,
    }));
    await activate(page.getByText(ja ? '閉じる' : 'Close', { exact: true }));
    await activate(button(ja ? '黒マス' : 'Shade'));
    const black = page.locator('#puzzle-canvas .surface-layer-answer > *');
    const enter = button(ja ? '仮置き開始' : 'Enter Trial');
    const accept = button(ja ? '確定' : 'Accept');
    const undo = button(ja ? '元に戻す' : 'Undo');
    const redo = button(ja ? 'やり直す' : 'Redo');
    const paint = async (column: number) => {
      const { x, y } = await point(page, column * 40 - 20, 20);
      if (isMobile) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
    };
    const positions = async () => black.evaluateAll(nodes => nodes.map(node => {
      const { x, y, width, height } = (node as SVGGraphicsElement).getBBox();
      return [x + width / 2, y + height / 2];
    }).sort((a, b) => a[0] - b[0]));
    const capture = async (name: string) => {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images).filter(i => i.getClientRects().length).map(i => i.decode()));
      });
      await page.screenshot({ path: info.outputPath(name + '.png') });
    };
    await paint(3);
    await expect(black).toHaveCount(1);
    const first = await positions();
    await activate(enter);
    await paint(4);
    await expect(black).toHaveCount(2);
    const both = await positions();
    await activate(enter);
    await paint(5);
    await expect(black).toHaveCount(3);
    await activate(button(ja ? '取消' : 'Reject'));
    await activate(accept);
    await expect(accept).toBeDisabled();
    expect(await positions()).toEqual(both);
    await activate(undo);
    await expect(black).toHaveCount(1);
    expect(await positions()).toEqual(first);
    await capture('trial-undo');
    await activate(redo);
    await expect(black).toHaveCount(2);
    await expect(redo).toBeDisabled();
    expect(await positions()).toEqual(both);
    await capture('trial-redo');
    await activate(enter);
    await paint(5);
    await activate(enter);
    await activate(button(ja ? '全て取消' : 'Reject All'));
    await expect(accept).toBeDisabled();
    expect(await positions()).toEqual(both);
    await activate(undo);
    expect(await positions()).toEqual(first);
    await activate(redo);
    expect(await positions()).toEqual(both);
  });
}
