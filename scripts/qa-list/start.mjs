import assert from 'node:assert/strict';
import { suite } from './registry.mjs';

suite('home', '/', async ({ page, button, text, record }) => {
  await text('モードを選択').waitFor();
  const routes = await page.locator('a').evaluateAll(list => list.map(link => link.getAttribute('href')));
  assert.deepEqual(new Set(routes), new Set(['/rules', '/play', '/edit', '/master', '/paint', '/svg-export']));
  await record('APP-01', 'ホームの各機能への入口', 'トップ画面を日本語で開き、6つのリンクの行き先を調べる。',
    'ルールDB、プレイ、ペイント、編集、マスター、画像出力を開ける。', '6つのリンクが想定したページを指した。');
  await button('英語').click();
  await page.reload();
  await text('Master').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('puzzlekit-language')), 'en');
  await record('APP-02', '言語の切り替えと保持', 'ホームで「英語」を選び、再読み込みする。',
    '再読み込み後も英語で表示する。', '英語の画面を復元し、言語設定に en を保持した。');
});

suite('small', '/master', async ({ page, title, button, record }) => {
  await title('新規作成 (Ctrl+N)').click();
  const dialog = page.getByRole('dialog', { name: '新規作成', exact: true });
  const presets = dialog.getByRole('group', { name: 'パズルプリセット' }).getByRole('button');
  await presets.last().click();
  assert.equal(await presets.last().getAttribute('aria-pressed'), 'true');
  for (const [n, width, height] of [[1, 320, 640], [2, 640, 320]]) {
    await page.setViewportSize({ width, height });
    await presets.last().scrollIntoViewIfNeeded();
    const create = button('作成', dialog);
    for (const item of [dialog.getByRole('heading'), create, button('NPGenerator…', dialog)]) {
      const box = await item.boundingBox();
      assert(box && box.y >= 0 && box.y + box.height <= height && box.x >= 0 && box.x + box.width <= width);
    }
    assert(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth));
    await record('APP-0' + (n + 2), '新規作成の' + (n === 1 ? '縦長' : '横長') + '画面',
      width + '×' + height + ' px で新規作成を開き、プリセット一覧の最後まで移動する。',
      '見出しと作成ボタンが画面内に収まる。', '見出し、作成、NPGenerator の3か所がすべて表示された。');
  }
}, { viewport: { width: 320, height: 640 } });


suite('rules', '/rules/?source=presets&rule=rule-0008', async ({ page, button, record, input, save, canvas }) => {
  const ready = page.locator('.rule-catalog[aria-busy=false]');
  await ready.waitFor();
  const results = page.locator('.rule-results button');
  const total = await results.count();
  assert(total > 0);
  assert((await page.locator('[data-source=kit]').innerText()).includes('solver-kit'));
  await record('DB-01', '標準パズルの制約と道具', 'ルールデータベースで「標準パズル」を開き、ぬりかべを選ぶ。',
    '標準一覧、作問と解答の道具、検証条件、解答エンジンを表示する。',
    '標準' + total + '件を表示。ぬりかべの解答エンジンは solver-kit。');
  await page.getByRole('searchbox').fill('rule-0021');
  const sudoku = results.filter({ hasText: '数独' });
  await sudoku.first().waitFor();
  await sudoku.first().click();
  assert.equal(await results.count(), 1);
  await record('DB-02', 'ルールIDで検索', '検索欄に rule-0021 と入力し、数独を選ぶ。',
    '数独だけを検索結果に表示する。', '検索結果は数独1件。');
  await button('例題を解く').click();
  await canvas.waitFor();
  const bar = page.locator('.rule-workspace-bar');
  assert.equal(await bar.locator('strong').innerText(), '数独');
  assert.equal(await button('解答', bar).getAttribute('aria-pressed'), 'true');
  await record('DB-03', '例題を解答モードで開く', '数独を選び「例題を解く」を押す。',
    '数独のヒントを保ったまま解答を始められる。', '数独の解答モードで盤面を開いた。');
  await button('作問', bar).click();
  await button('解く').waitFor();
  assert.equal(await button('作問', bar).getAttribute('aria-pressed'), 'true');
  await record('DB-04', '作問モードに戻る', '数独の例題から「作問」を押す。',
    '問題を編集でき、自動解答のボタンが使える。', '作問モードに切り替わり「解く」が表示された。');
  await button('一覧に戻る', bar).click();
  await ready.waitFor();
  const invalid = JSON.parse(input('sudoku'));
  invalid.version = -1;
  const bytes = Buffer.from(JSON.stringify(invalid));
  await page.locator('.rule-db-bar input[type=file]').setInputFiles({ name: 'invalid.json', buffer: bytes, mimeType: 'application/json' });
  await page.getByText(/この盤面を開けません/).first().waitFor();
  assert.equal(await canvas.count(), 0);
  await record('DB-05', '保存形式の異常を検出', '数独のルール付きJSONの version を -1 にして「JSON を開く」で選ぶ。',
    '非対応の保存形式を拒否し、一覧にとどまる。', '「この盤面を開けません」と表示。盤面は開かなかった。',
    [save('invalid-version.json', bytes)]);
});

suite('catalog', '/rules/', async ({ page, button, record }) => {
  await page.locator('.rule-catalog[aria-busy=false]').waitFor();
  const rows = page.locator('.rule-results button');
  const total = await rows.count();
  const filter = page.locator('.rule-db-status').getByRole('button').filter({ hasText: /Tapa/ });
  await filter.waitFor();
  assert(total > 0);
  await record('DB-06', '追加パックを含む総合一覧', 'Engine と Tapa を同梱したビルドで「総合一覧に戻る」を押す。',
    '標準セットと追加パックの両方を表示する。', '両パックを読み込み、一覧に' + total + '件を表示した。');
  await filter.click();
  const count = await rows.count();
  assert(count > 0 && count < total);
  const label = await filter.innerText();
  assert(label.includes('(' + count + ')'));
  await record('DB-07', 'Tapa バリアントの絞り込み', '総合一覧で「Tapa バリアント集」を選ぶ。',
    '一覧の件数と絞り込みボタンの件数が一致する。', count + '件に絞り込まれ、表示件数と一致した。');
  await button('改修点一覧').click();
  await button('一覧に戻る').waitFor();
  await record('DB-08', '改修点一覧の参照', '総合一覧の「改修点一覧」を開く。', '一覧から対応状況を参照できる。',
    '改修点の画面が開き、一覧へ戻るボタンが表示された。');
});


for (const size of [9, 6]) {
  suite('np' + size, '/master', async ({ page, title, button, record, save, master }) => {
    await title('新規作成 (Ctrl+N)').click();
    await button('NPGenerator…').click();
    const dialog = page.getByRole('heading', { name: 'NPGenerator 2007' });
    await dialog.waitFor();
    const spin = name => page.getByRole('spinbutton', { name, exact: true });
    if (size === 6) {
      await spin('サイズ').fill('6');
      await page.getByRole('combobox', { name: 'ブロック', exact: true }).selectOption('rectangle');
      await spin('ブロック幅').fill('3');
      await spin('ブロック高さ').fill('2');
    }
    await page.getByRole('checkbox', { name: 'シード変更（手動指定）' }).check();
    await page.getByRole('textbox', { name: 'シード', exact: true }).fill('1');
    await page.getByRole('combobox', { name: '対称性' }).selectOption('rot2');
    const prefix = size === 6 ? 3 : 0;
    const shape = size === 6 ? '6×6、幅3、高さ2' : '9×9、標準ブロック';
    const label = size + '×' + size;
    await record('NP-0' + (prefix + 1), label + 'のナンプレ生成条件', '新規作成で NPGenerator を開き、' + shape + 'とシード1、180度回転を指定する。',
      '指定したサイズ、ブロック、対称性、シードを表示する。', '条件を入力し、生成操作を受け付ける状態になった。');
    await button('生成する').click();
    const result = page.getByText(/判定[：:]\s*一意解/).first();
    await result.waitFor({ timeout: 60_000 });
    const difficulty = (await page.getByText(/難易度[：:]/).first().innerText()).split('\n')[0];
    await record('NP-0' + (prefix + 2), label + 'の生成と一意性判定', shape + '、シード1、180度回転で「生成する」を押す。',
      '問題の生成が完了し、一意解と難易度を表示する。', '一意解を確認。' + difficulty.replace(/[：:]\s*/, 'は') + '。');
    await button('問題をpuzzle-kitへ反映').click();
    await dialog.waitFor({ state: 'hidden' });
    const board = await master();
    const { grid, state } = JSON.parse(board);
    assert.equal(grid.rows, size);
    assert.equal(grid.cols, size);
    const n = Object.keys(state.problem.numbers).length;
    assert(n > 0 && n < size * size);
    assert.equal(Object.keys(state.answer.numbers).length, 0);
    await record('NP-0' + (prefix + 3), label + 'の問題を編集画面へ反映', '生成後に「問題をpuzzle-kitへ反映」を押し、保存する。',
      label + 'の問題だけを反映する。', label + 'の問題にヒント' + n + '個、解答の数字は0個。', [save('np' + size + '.json', board)]);
  });
}
