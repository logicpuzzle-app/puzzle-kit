import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { blocked, crosses, product, question, sequence, visible } from './fixtures/value-boards';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

for (const [name, make, tool, entries, language] of [
  ['required digit', question, 'question', [[0, 1, '2']], 'en'],
  ['zero and blank', visible, 'question', [[0, 1, '0']], 'ja'],
  ['product', product, 'product', [[0, 0, '1'], [0, 1, '2'], [1, 0, '2'], [1, 1, '1']], 'en'],
  ['fixed crosses', crosses, 'cross', [[1, 1, '4']], 'ja'],
  ['printed sum', blocked, 'sum', [[0, 1, '3'], [1, 0, '3'], [1, 1, '3']], 'en'],
  ['excluded cell', sequence, 'unused', [[1, 1, '3']], 'ja'],
] as const) {
  test('value board preserves ' + name + ' across input, undo, replay and solve', async ({ page }, info) => {
    const { cell, mode, verify, button } = await openBoardExample(page, info, make(), tool, language);
    const ja = language === 'ja';
    const panel = page.locator('.rule-board-tools');
    const numbers = page.locator('.number-layer-answer text');
    const checkSpacing = async () => {
      if (!['product', 'required digit', 'zero and blank'].includes(name)) return;
      const hints = page.locator('[data-digit-part="hint"]');
      const digits = page.locator('[data-digit-part="answer"]');
      await expect(hints).toHaveCount(entries.length);
      await expect(digits).toHaveCount(entries.length);
      await page.evaluate(() => document.fonts.ready);
      const overlap = await page.locator('#puzzle-canvas').evaluate(svg => {
        const boxes = (part: string) => [...svg.querySelectorAll('[data-digit-part="' + part + '"]')]
          .map(node => node.getBoundingClientRect());
        return boxes('hint').some(a => boxes('answer').some(b =>
          a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom));
      });
      expect(overlap).toBe(false);
    };
    await verify('possible');
    await verify('incorrect');
    for (const [r, c, value] of entries) {
      await cell(r, c);
      await panel.getByRole('button', { name: value, exact: true }).click();
    }
    await expect(numbers).toHaveCount(entries.length);
    await checkSpacing();
    await verify('correct');
    await button(ja ? '元に戻す' : 'Undo').click();
    await verify('incorrect');
    await button(ja ? 'やり直す' : 'Redo').click();
    await verify('correct');
    const [download] = await Promise.all([
      page.waitForEvent('download'), button(ja ? 'ルール付き保存' : 'Save with rules').click(),
    ]);
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({
      name: 'digits.json', mimeType: 'application/json', buffer: await readFile(await download.path()),
    });
    await expect(numbers).toHaveCount(entries.length);
    await verify('correct');
    await mode(ja ? '作問' : 'Editor');
    await button(ja ? '解く' : 'Solve').click();
    await expect(page.locator('.solver-layer text')).toHaveCount(entries.length);
    await expect(numbers).toHaveCount(0);
    await checkSpacing();
    await button(ja ? '終了' : 'Exit').click();
    await mode(ja ? '解答' : 'Player');
    await verify('correct');
  });
}
