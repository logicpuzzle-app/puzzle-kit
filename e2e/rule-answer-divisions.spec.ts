import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import divisions from './fixtures/answer-divisions.json' with { type: 'json' };
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

for (const record of divisions.records) {
  test('edit, divide and reopen ' + record.name, async ({ page }, info) => {
    const sample = { ...divisions, examples: 1, records: [record] };
    const circle = record.id === 'family-photo', gray = record.id === 'double-choco';
    const { button, mode, cell, verify, stroke, tap } = await openBoardExample(page, info, sample, record.editor.tools[0]);
    const tool = (name: string) => page.locator('.rule-board-tools').getByRole('button', { name, exact: true });
    const lines = page.locator('.line-layer-answer path:not([stroke-opacity])');
    const crosses = page.locator('.symbol-layer-answer > g');
    const layer = page.locator(circle ? '.symbol-layer-problem circle' : '.surface-layer-problem [fill="#d4d4d4"]');
    const numbers = page.locator('.number-layer-problem text');
    await expect(tool('Borders')).toHaveAttribute('aria-pressed', 'true');
    await verify('possible');
    await verify('incorrect');
    await stroke(0, 0, 0, 2);
    await expect(lines).toHaveCount(0);
    if (gray || circle) {
      await mode('Editor');
      await expect(layer).toHaveCount(2);
      await tool(gray ? 'Gray cell' : 'Circle').click();
      await cell(0, 0);
      await expect(layer).toHaveCount(1);
      await expect(numbers).toHaveCount(2);
      await cell(0, 0);
      await expect(layer).toHaveCount(2);
      await expect(numbers).toHaveCount(2);
      await tool(gray ? 'Number' : 'Number (0 and up)').click();
      await cell(0, 0);
      await tool('?').click();
      await expect(numbers.filter({ hasText: '?' })).toHaveCount(1);
      await expect(layer).toHaveCount(2);
      await button('Undo').click();
      await expect(numbers.filter({ hasText: '?' })).toHaveCount(0);
      // Tapping an existing clue advanced its number before we entered '?'.
      await expect(numbers.filter({ hasText: circle ? '3' : '2' })).toHaveCount(1);
      await button('Undo').click();
      await expect(numbers).toHaveText(circle ? ['2', '0'] : ['1', '1']);
      await expect(layer).toHaveCount(2);
      await mode('Player');
    }
    const divide = () => gray ? stroke(1, 0, 1, 2) : stroke(0, 1, 2, 1);
    await divide();
    await expect(lines).toHaveCount(2);
    await verify('correct');
    await tool('No border').click();
    await tap(0, 0.5);
    await expect(crosses).toHaveCount(0);
    if (gray) await tap(1, 0.5);
    else await tap(0.5, 1);
    await expect(lines).toHaveCount(1);
    await expect(crosses).toHaveCount(1);
    await verify('conflict');
    await button('Undo').click();
    await expect(lines).toHaveCount(2);
    await expect(crosses).toHaveCount(0);
    if (gray) await tap(0.5, 1);
    else await tap(1, 0.5);
    await expect(crosses).toHaveCount(1);
    await verify('correct');
    const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({
      name: 'parts.json', mimeType: 'application/json', buffer: await readFile(await file.path()),
    });
    await expect(lines).toHaveCount(2);
    await expect(crosses).toHaveCount(1);
    if (gray || circle) await expect(layer).toHaveCount(2);
    await verify('correct');
    await mode('Editor');
    await button('Solve').click();
    await expect(page.locator('.solver-layer > line')).toHaveCount(2);
    await expect(page.locator('.solver-layer > g')).toHaveCount(2);
    await button('Exit').click();
    await expect(crosses).toHaveCount(1);
  });
}
