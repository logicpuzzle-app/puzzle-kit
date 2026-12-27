import { expect, isRecordingQA, test } from './fixtures';
import { point } from './canvas-point';
import type { Locator } from '@playwright/test';

for (const rule of [false, true]) {
  test(`number pad waits until the solver closes in the ${rule ? 'rule' : 'regular'} editor`, { tag: '@production' },
    async ({ page, context, isMobile }, info) => {
      const activate = async (control: Locator) => {
        if (isMobile) await control.tap(); else await control.click();
      };
      const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
      const clues = page.locator('#puzzle-canvas .directional-clue-layer.problem text, #puzzle-canvas .number-layer-problem text');
      const pad = page.getByRole('button', { name: '5', exact: true });
      const tap = async (x: number, y: number) => {
        const p = await point(page, x, y);
        if (isMobile) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
      };
      await page.addInitScript(lang => localStorage.setItem('puzzlekit-language', lang), rule ? 'en' : 'ja');
      if (rule) {
        await page.goto('/rules/?source=presets&rule=rule-0008');
        await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
        await activate(button('Play example'));
        await activate(page.locator('.rule-workspace-bar').getByRole('button', { name: 'Editor', exact: true }));
        await activate(page.getByTitle('Enter numbers in cells', { exact: true }));
        const first = (await clues.filter({ hasText: /^5$/ }).boundingBox())!;
        const x = first.x + first.width / 2, y = first.y + first.height / 2;
        if (isMobile) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
        await activate(page.getByTitle('Backspace', { exact: true }));
        await activate(button('5'));
      } else {
        await page.goto('/edit');
        await page.getByRole('combobox').selectOption({ label: 'ぬりかべ' });
        await activate(button('グリッド設定'));
        for (const label of ['行数', '列数']) await page.getByLabel(label, { exact: true }).fill('2');
        await activate(button('適用'));
        await activate(page.getByTitle('セルに数字を入力', { exact: true }));
        for (const [x, y] of [[20, 20], [60, 20], [20, 60], [60, 60]]) await tap(x, y);
      }
      const values = rule ? ['2', '1', '3', '5'] : ['1', '1', '1', '1'];
      await expect(clues).toHaveText(values, { timeout: 4000 });
      await expect(pad).toBeVisible();
      let release!: () => void;
      const hold = new Promise<void>(resolve => { release = resolve; });
      await context.route('**/solver-kit/sdk/v1/index.js', async route => {
        await hold;
        await route.fallback();
      }, { times: 1 });
      try {
        await activate(page.getByTitle(rule ? 'Solve' : '解く', { exact: true }).first());
        await expect(button(rule ? 'Cancel' : '中断')).toBeVisible();
        await expect(pad).toHaveCount(0, { timeout: 2000 });
      } finally {
        release();
      }
      await expect(page.getByText(rule ? 'Solved' : '解が存在しません', { exact: true }).first()).toBeVisible();
      await expect(page.locator('#puzzle-canvas .solver-layer')).toHaveCount(rule ? 1 : 0);
      await expect(pad).toHaveCount(0);
      await expect(clues).toHaveText(values);
      for (const clue of await clues.all()) await expect(clue).toBeInViewport({ ratio: 0.99 });
      if (isRecordingQA(info)) await page.screenshot({ path: info.outputPath('result.png') });
      await activate(button(rule ? 'Exit' : '終了'));
      await expect(pad).toBeVisible();
      await expect(clues).toHaveText(values);
      await expect(page.locator('#puzzle-canvas .solver-layer')).toHaveCount(0);
      if (isRecordingQA(info)) await page.screenshot({ path: info.outputPath('input-again.png') });
      await page.locator('[data-canvas-zoom] button').last().click({ trial: true });
      await activate(button('6'));
      await expect(clues).not.toHaveText(values);
      await activate(page.getByTitle(rule ? 'Undo' : '元に戻す', { exact: true }).first());
      await expect(clues).toHaveText(values);
    });
}
