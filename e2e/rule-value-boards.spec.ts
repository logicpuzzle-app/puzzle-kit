import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { blocked, circles, crosses, hundreds, perimeterBoard, product, question, sequence, squares, stones, visible } from './fixtures/value-boards';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

for (const [name, make, tool, entries, language] of [
  ['required digit', question, 'question', [[0, 1, '2']], 'en'],
  ['zero and blank', visible, 'question', [[0, 1, '0']], 'ja'],
  ['product', product, 'product', [[0, 0, '1'], [0, 1, '2'], [1, 0, '2'], [1, 1, '1']], 'en'],
  ['fixed crosses', crosses, 'cross', [[1, 1, '4']], 'ja'],
  ['printed sum', blocked, 'sum', [[0, 1, '3'], [1, 0, '3'], [1, 1, '3']], 'en'],
  ['stone', stones, 'stone', [[0, 0, '1']], 'ja'],
  ['some-number', squares, 'some-number', [[0, 1, '1']], 'en'],
  ['circle', circles, 'circle', [[0, 1, '10']], 'ja'],
  ['excluded cell', sequence, 'unused', [[1, 1, '3']], 'ja'],
] as const) {
  test('value board preserves ' + name + ' across input, undo, replay and solve', async ({ page }, info) => {
    const { cell, mode, verify, button } = await openBoardExample(page, info, make(), tool, language);
    const ja = language === 'ja';
    const panel = page.locator('.rule-board-tools');
    const numbers = page.locator('.number-layer-answer text');
    const checkSpacing = async () => {
      if (name === 'circle') {
        await expect(page.locator('[data-digit-site="circle"]')).toHaveCount(1);
        await expect(page.locator('[data-digit-site="inactive"]')).toHaveCount(1);
        await expect(page.locator('[data-clue-circle="5"]')).toHaveCount(2);
        return;
      }
      const symbol = name === 'stone' || name === 'some-number';
      if (!symbol && !['product', 'required digit', 'zero and blank'].includes(name)) return;
      const hints = page.locator(symbol ? '[data-digit-site="' + name + '"]' : '[data-digit-part="hint"]');
      const digits = page.locator('[data-digit-part="answer"]');
      await expect(hints).toHaveCount(entries.length);
      await expect(digits).toHaveCount(entries.length);
      await page.evaluate(() => document.fonts.ready);
      const boxes = (nodes: typeof digits) => nodes.evaluateAll(all => all.map(n => n.getBoundingClientRect().toJSON()));
      const printed = await boxes(hints);
      const player = await boxes(digits);
      expect(printed.some(a => player.some(b =>
        a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom))).toBe(false);
    };
    await verify('possible');
    await verify('incorrect');
    for (const [r, c, value] of entries) {
      await cell(r, c);
      for (const n of value) await panel.getByRole('button', { name: n, exact: true }).click();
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

test('three-digit givens, entries and previews fit within their own cells', async ({ page }, info) => {
  const { mode, button, cell, point, verify } = await openBoardExample(page, info, hundreds(), 'bound-number');
  const check = async (selector: string, r: number, c: number, value: string) => {
    const digit = page.locator(selector + ' text').filter({ hasText: value });
    await expect(digit).toHaveText(value);
    await page.evaluate(() => document.fonts.ready);
    const [left] = await point(r, c);
    const [right] = await point(r, c + 1);
    const span = await digit.evaluate((node: SVGTextElement) => {
      const screen = node.getScreenCTM()!;
      const first = node.getStartPositionOfChar(0).matrixTransform(screen);
      const last = node.getEndPositionOfChar(node.getNumberOfChars() - 1).matrixTransform(screen);
      return [first.x, last.x];
    });
    expect(span[0]).toBeGreaterThan(left + 1);
    expect(span[1]).toBeGreaterThan(span[0]);
    expect(span[1]).toBeLessThan(right - 1);
  };
  await check('.number-layer-problem', 0, 0, '100');
  await cell(0, 1);
  await expect(page.locator('.number-layer-answer text')).toHaveCount(0);
  for (const name of '101') {
    await page.locator('.rule-board-tools').getByRole('button', { name, exact: true }).click();
  }
  await cell(1, 0);
  await cell(0, 1);
  await check('.number-layer-answer', 0, 1, '101');
  await button('Undo').click();
  await expect(page.locator('.number-layer-answer text')).toHaveText('10');
  await page.keyboard.press('1');
  await check('.number-layer-answer', 0, 1, '101');
  await verify('correct');
  await mode('Editor');
  await button('Solve').click();
  await check('.solver-layer', 0, 1, '101');
});

for (const sandwich of [false, true]) {
  const name = sandwich ? 'Sum between matching numbers' : 'Visible buildings';
  test(name + ' keeps the opposite sides independent during editing and play', async ({ page }, info) => {
    const tool = sandwich ? 'outside-number-zero' : 'outside-number';
    const { mode, button, cell, verify } = await openBoardExample(page, info, perimeterBoard(sandwich), tool);
    const rim = (side: string) => page.locator('.outside-clue-layer [data-clue-side="' + side + '"][data-clue-index="0"] text');
    await expect(rim('top')).toHaveText(sandwich ? '0' : '2');
    await expect(rim('bottom')).toHaveText(sandwich ? '0' : '1');
    await verify('possible');
    await mode('Editor');
    const panel = page.getByRole('group', { name, exact: true });
    await panel.getByRole('combobox', { name: 'Side of grid' }).selectOption('bottom');
    const input = panel.getByRole('combobox', { name, exact: true });
    await input.selectOption('');
    await expect(rim('bottom')).toHaveCount(0);
    await expect(rim('top')).toHaveText(sandwich ? '0' : '2');
    await input.selectOption(sandwich ? '0' : '1');
    await expect(rim('bottom')).toHaveText(sandwich ? '0' : '1');
    await mode('Player');
    const pad = (value: string) => page.locator('.rule-board-tools').getByRole('button', { name: value, exact: true });
    for (const [i, n] of (sandwich ? [1, 1, 1, 1] : [0, 2, 2, 1]).entries()) {
      if (!n) continue;
      await cell(Math.floor(i / 2), i % 2);
      await expect(pad(sandwich ? '2' : '3')).toBeDisabled();
      await pad(String(n)).click();
    }
    await verify('correct');
    await button('Undo').click();
    await verify('incorrect');
    await button('Redo').click();
    await verify('correct');
  });
}
