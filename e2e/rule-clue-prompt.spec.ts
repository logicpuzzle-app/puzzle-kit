import { readFile } from 'node:fs/promises';
import { expect, requireRulePack, test } from './fixtures';

requireRulePack('tapa');

for (const [lang, kind] of [['ja', 'progressive'], ['en', 'tapa']]) {
  test('selecting a cell on a 6 by 10 board after resizing (' + kind + ')', async ({ page }, info) => {
    const t = (ja: string, en: string) => lang === 'ja' ? ja : en;
    let installed = false;
    page.on('response', response => {
      if (new URL(response.url()).pathname === '/rule-tapa/manifest.json') installed = true;
    });
    await page.addInitScript(l => localStorage.setItem('puzzlekit-language', l), lang);
    await page.goto('/rules/?rule=tapa-' + kind);
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    test.skip(!installed && !process.env.RULE_KIT_FULL_QA, 'Requires the optional collection');
    await page.locator('.rule-builtin').getByRole('button', { name: t('作問する', 'Edit'), exact: true }).click();
    const click = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
    const settings = t('グリッド設定', 'Grid Settings');
    await click(settings);
    const dialog = page.getByRole('heading', { name: settings, exact: true }).locator('..');
    await dialog.getByRole('spinbutton', { name: t('行数', 'Rows') }).fill('6');
    await dialog.getByRole('spinbutton', { name: t('列数', 'Columns') }).fill('10');
    await click(t('適用', 'Apply'));
    const tools = page.locator('.rule-board-tools');
    await expect(tools).toHaveText(t('ヒントを入れるマスを選んでください。', 'Select a cell to enter a clue.'));
    const field = tools.getByRole('textbox', { name: t('周囲の黒マスのかたまり', 'Shaded runs around this cell') });
    const select = async () => {
      const grid = page.locator('.topology-grid-lines,.square-grid-lines').first();
      await expect(grid).toBeVisible();
      const box = (await grid.boundingBox())!;
      const x = box.x + box.width * 8.5 / 10;
      const y = box.y + box.height * 4.5 / 6;
      if (info.project.use.hasTouch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    };
    await select();
    await field.fill('1,2');
    await tools.locator('button[type="submit"]').click();
    await expect(page.locator('.ring-hints > [aria-label]')).toHaveCount(1);
    const [download] = await Promise.all([page.waitForEvent('download'), click(t('ルール付き保存', 'Save with rules'))]);
    const buffer = await readFile(await download.path());
    expect(JSON.parse(buffer.toString('utf8')).board.grid).toMatchObject({ rows: 6, cols: 10 });
    await page.reload();
    await expect(page.locator('.rule-catalog')).toHaveAttribute('aria-busy', 'false');
    await page.locator('.rule-db-bar input[type=file]').setInputFiles({ buffer, name: 'hint.json', mimeType: 'application/json' });
    await expect(page.locator('.ring-hints > [aria-label]')).toHaveCount(1);
    await select();
    await expect(field).toHaveValue('1,2');
  });
}
