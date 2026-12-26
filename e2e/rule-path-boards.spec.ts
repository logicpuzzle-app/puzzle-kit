import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';
import { around, pearls, regions } from './fixtures/path-boards';
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

for (const example of [around, pearls]) {
  test('draw, exclude and reopen ' + example.records[0].name, async ({ page }, info) => {
    const frame = example === around;
    const { button, mode, cell, verify, stroke, tap } =
      await openBoardExample(page, info, example, example.records[0].editor.tools[0]);
    const tool = (name: string) => page.locator('.rule-board-tools').getByRole('button', { name, exact: true });
    const lines = page.locator('.line-layer-answer path:not([stroke-opacity])');
    const crosses = page.locator('.symbol-layer-answer > g');
    const count = frame ? 8 : 2;
    await expect(tool(frame ? 'Vertex lines' : 'Cell lines')).toHaveAttribute('aria-pressed', 'true');
    await verify('possible');
    await verify('incorrect');
    if (frame) {
      await stroke(0, 0, 0, 2);
      await stroke(0, 2, 2, 2);
      await stroke(2, 2, 2, 0);
      await stroke(2, 0, 0, 0);
    } else {
      const gray = page.locator('.symbol-layer-problem circle[fill="#999999"]');
      await expect(gray).toHaveCount(1);
      await mode('Editor');
      await tool('Gray circle').click();
      await cell(0, 1);
      await expect(gray).toHaveCount(0);
      await button('Undo').click();
      await expect(gray).toHaveCount(1);
      await mode('Player');
      await stroke(0.5, 0.5, 0.5, 1.5);
      await stroke(0.5, 1.5, 1.5, 1.5);
    }
    await expect(lines).toHaveCount(count);
    await verify('correct');
    await tool('No line').click();
    if (frame) await tap(0, 0.5);
    else await tap(0.5, 1);
    await expect(lines).toHaveCount(count - 1);
    await expect(crosses).toHaveCount(1);
    await verify('conflict');
    await button('Undo').click();
    await expect(lines).toHaveCount(count);
    await expect(crosses).toHaveCount(0);
    await verify('correct');
    const [file] = await Promise.all([page.waitForEvent('download'), button('Save with rules').click()]);
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({
      name: 'route.json', mimeType: 'application/json', buffer: await readFile(await file.path()),
    });
    await expect(lines).toHaveCount(count);
    await verify('correct');
    await mode('Editor');
    await button('Solve').click();
    await expect(page.locator('.solver-layer > line')).toHaveCount(count);
    await button('Exit').click();
    await expect(lines).toHaveCount(count);
  });
}

test('a printed boundary counts at submission and cannot receive a negative mark', async ({ page }, info) => {
  const { verify, tap, stroke } = await openBoardExample(page, info, regions, 'region');
  await expect(page.locator('.line-layer-problem path:not([stroke-opacity])')).toHaveCount(2);
  await verify('correct');
  await stroke(1, 0, 1, 2);
  await expect(page.locator('.line-layer-answer path:not([stroke-opacity])')).toHaveCount(0);
  await page.locator('.rule-board-tools').getByRole('button', { name: 'No border', exact: true }).click();
  await tap(1, 0.5);
  await expect(page.locator('.symbol-layer-answer > g')).toHaveCount(0);
  await tap(0.5, 1);
  await expect(page.locator('.symbol-layer-answer > g')).toHaveCount(1);
  await verify('correct');
});
