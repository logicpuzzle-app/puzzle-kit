import { expect, requireRulePack, test } from './fixtures';
import directions from './fixtures/direction-letters.json' with { type: 'json' };
import { openBoardExample } from './rule-board-example';

requireRulePack('engine');

for (const language of ['ja', 'en'] as const) {
  test('a smaller Makaro room explains the limit before saving or judging in ' + language, async ({ page }, info) => {
    const record = directions.records.find(r => r.id === 'makaro')!;
    const sample = { ...directions, examples: 1, records: [record] };
    const { cell, button, mode } = await openBoardExample(page, info, sample, record.editor.tools[0], language);
    const text = (ja: string, en: string) => language === 'ja' ? ja : en;
    const given = text('1行1列のヒント「2」はこの部屋の白マス数（1）を超えています。',
      'The clue 2 at row 1, column 1 exceeds the room’s white cell count (1).');
    const bar = page.locator('.rule-workspace-bar');
    const alert = bar.getByRole('alert');
    const status = page.locator('.rule-board-tools [role=status]');
    const save = bar.getByRole('button', { name: text('ルール付き保存', 'Save with rules') });
    const invalid = async (problem: string) => {
      await save.click();
      await expect(alert).toContainText(problem, { timeout: 4000 });
      // In landscape the notice must not squeeze the title to single letters.
      const viewport = page.viewportSize();
      if (info.project.use.hasTouch && viewport && problem === given) {
        await page.setViewportSize({ width: 568, height: 320 });
        await expect.poll(() => bar.locator('strong').evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getClientRects().length;
        }), { timeout: 3000 }).toBe(1);
        await expect(alert).toBeInViewport({ ratio: 1 });
        await expect(page.locator('#puzzle-canvas')).toBeInViewport();
        await page.setViewportSize(viewport);
      }
      await mode(text('解答', 'Player'));
      await expect(alert).toHaveCount(0);
      for (const op of [text('途中チェック', 'Check progress'), text('解答判定', 'Submit answer')]) {
        await button(op).click();
        await expect(status).toHaveAttribute('data-result', 'checkError');
        await expect(status).toHaveText(problem);
        await expect(status.getByRole('button')).toHaveCount(0);
      }
      await mode(text('作問', 'Editor'));
      await save.click();
      await expect(alert).toContainText(problem);
      await button(text('元に戻す', 'Undo')).click();
      await expect(alert).toHaveCount(0);
      const [file] = await Promise.all([page.waitForEvent('download'), save.click()]);
      await file.delete();
    };

    await mode(text('作問', 'Editor'));
    await button(text('上', 'Up')).click();
    await cell(1, 0);
    await button(text('解く', 'Solve')).click();
    await expect(page.locator('p').filter({ hasText: given })).toBeVisible();
    await page.keyboard.press('Escape');
    await button(text('終了', 'Dismiss')).click();
    await invalid(given);

    await mode(text('解答', 'Player'));
    await cell(1, 2);
    await button('2').click();
    await mode(text('作問', 'Editor'));
    await button(text('黒マス', 'Black cell')).click();
    await cell(0, 2);
    await invalid(text('2行3列の解答「2」はこの部屋の白マス数（1）を超えています。',
      'The answer 2 at row 2, column 3 exceeds the room’s white cell count (1).'));
    await mode(text('解答', 'Player'));
    await button(text('途中チェック', 'Check progress')).click();
    await expect(status).toHaveAttribute('data-result', 'possible');
  });
}
