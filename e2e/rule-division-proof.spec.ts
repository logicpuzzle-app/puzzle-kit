import { expect, requireRulePack, test } from './fixtures';
import divisions from './fixtures/answer-divisions.json' with { type: 'json' };
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

for (const lang of ['ja', 'en'] as const) {
  test('only confirmed connections around a divider prove a conflict in ' + lang, async ({ page }, info) => {
    const source = divisions.records.find(row => row.id === 'double-choco')!;
    const record = {
      ...source,
      en: ['The two pieces must match after rotation or reflection.'],
      ja: ['白と灰色の部分は回転や裏返しでぴったり重なるようにします。'],
      boardSample: { h: 2, w: 2, cells: ['gray', 'gray', null, null] },
    };
    const sample = { ...divisions, examples: 1, records: [record] };
    const { button, stroke, tap, verify } = await openBoardExample(page, info, sample, 'gray', lang);
    const japanese = lang === 'ja';
    const tools = page.locator('.rule-board-tools');
    const status = tools.getByRole('status');
    const marked = page.locator('.manual-review li mark');
    const cells = page.locator('#puzzle-canvas [fill="#dc2626"]');
    const segments = page.locator('#puzzle-canvas [data-violation-segment]');
    const proof = async () => {
      await expect(status).toHaveText(japanese ? '境界線の両側が別の経路でつながっています。' : 'Both sides of this border are still connected.');
      await expect(cells).toHaveCount(4);
      await expect(segments).toHaveCount(1);
      await expect(segments).toHaveAttribute('data-violation-segment', 'vertex');
      await expect(marked).toHaveText(record[lang][0]);
    };

    // The bottom border can still be added. Only submission treats a blank as open.
    await stroke(0, 1, 1, 1);
    await verify('possible');
    await verify('incorrect');
    await proof();
    await verify('possible');
    await expect(segments).toHaveCount(0);

    await tools.getByRole('button', { name: japanese ? '境界なし' : 'No border', exact: true }).click();
    await tap(1, .5);
    await tap(1, 1.5);
    await verify('possible');
    await tap(1.5, 1);
    await verify('conflict');
    await proof();
    await status.getByRole('button').click();
    await expect(marked).toBeInViewport();
    await page.keyboard.press('Escape');
    await expect(marked).toHaveCount(0);
    await button(japanese ? '元に戻す' : 'Undo').click();
    await expect(cells).toHaveCount(0);
    await expect(segments).toHaveCount(0);
    await verify('possible');
    await tools.getByRole('button', { name: japanese ? '境界線' : 'Borders', exact: true }).click();
    await stroke(1, 1, 2, 1);
    await verify('correct');
  });
}
