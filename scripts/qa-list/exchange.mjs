import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { offlineOrigin } from '../../e2e/offline-rules.ts';
import { elements, suite } from './registry.mjs';

suite('exchange', '/master', async ({ page, title, button, record, input, save, master, download, upload, text }) => {
  const entry = JSON.parse(input('sudoku', 'check'));
  const urlFile = save('sudoku-url.txt', entry.url);
  const fromUrl = async url => {
    await title('Penpa/puzz.linkからインポート').click();
    await page.getByPlaceholder(/puzz\.link/).fill(url);
    await page.locator('form').filter({ has: page.getByPlaceholder(/puzz\.link/) }).getByRole('button', { name: 'インポート', exact: true }).click();
  };
  const example = JSON.parse(input('nurikabe', 'check'));
  await fromUrl(example.url);
  await text('パズルをインポートしました！').waitFor();
  await text('閉じる').click();
  const wall = await master();
  assert.equal(JSON.parse(wall).constraintSettings.currentSchemaId, 'nurikabe');
  assert.equal(elements(wall, 'problem', 'numbers').length, example.problem.numbers);
  await record('IO-01', 'puzz.linkの問題を読み込む', 'マスターのURLインポートに添付のぬりかべURLを貼り付ける。',
    '5×5のぬりかべとしてヒントを復元する。', 'ぬりかべを選択し、ヒント' + example.problem.numbers + '個を復元した。',
    [save('nurikabe-url.txt', example.url), save('nurikabe.json', wall)]);
  await fromUrl(entry.url);
  const fail = text('パズルのインポートに失敗しました');
  const success = text('パズルをインポートしました！');
  await fail.or(success).first().waitFor();
  const source = '標準例題の数独を、SDKに渡したものと同じpuzz.link形式のURLから読み込む。';
  const expected = '9×9の数独にヒント' + entry.problem.numbers + '個を正しい位置で表示する。';
  const puzzle = Buffer.from(JSON.stringify(JSON.parse(input('sudoku')).board));
  const original = save('sudoku.json', puzzle);
  if (await fail.isVisible()) {
    await record('IO-09', '数独URLの空きマス', source, expected,
      '「パズルのインポートに失敗しました」と表示。JSONからは同じ問題を読み込める。', [urlFile, original], '要修正');
    await text('閉じる').click();
    await upload(title('開く (Ctrl+O)'), 'sudoku.json', puzzle);
  } else {
    await text('閉じる').click();
    await record('IO-09', '数独URLの空きマス', source, expected,
      '9×9の数独を読み込み、' + entry.problem.numbers + '個のヒントを復元した。', [urlFile, original]);
  }
  await expect.poll(async () => elements(await master(), 'problem', 'numbers').length).toBe(entry.problem.numbers);
  const raw = await master();
  assert.equal(JSON.parse(raw).constraintSettings.currentSchemaId, 'sudoku');
  const png = await download(title('PNG形式でエクスポート'));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  assert(w > 0 && w === h);
  await button('ファイル').click();
  await record('IO-02', '盤面をPNGで保存', '数独の盤面を上部のPNGアイコンで書き出し、ファイルメニューで他の出力形式も確認する。',
    '正方形のPNGが保存される。', '出力は' + w + '×' + h + ' px のPNG。', [original, save('sudoku.png', png)]);
  await text('SVG形式でエクスポート').waitFor();
  const svg = await download(text('SVG形式でエクスポート'));
  assert(svg.toString().includes('<svg'));
  await record('IO-03', 'マスターのSVG書き出し', 'ファイルメニューで「SVG形式でエクスポート」を押す。',
    'SVGとして盤面を保存する。', 'ダウンロードしたファイルにSVG要素を確認した。', [original, save('sudoku.svg', svg)]);
  const bad = Buffer.from('{"grid":null}');
  await upload(title('開く (Ctrl+O)'), 'invalid.json', bad);
  await text('無効なファイル形式です').waitFor();
  await record('IO-04', '壊れたJSONの読込', '有効な盤面を開いた状態で、grid が null のJSONを読み込む。',
    '無効なファイル形式として扱う。', '「無効なファイル形式です」と表示した。', [save('invalid.json', bad)]);
  await text('閉じる').click();
  assert.deepEqual(JSON.parse(await master()).state, JSON.parse(raw).state);
  await fromUrl('not-a-puzzle');
  await text('無効なPenpa URLです').waitFor();
  await record('IO-05', 'URLの形式チェック', '数独を表示した状態で、URLインポートに not-a-puzzle と入力する。',
    '不明な形式を拒否し、数独の問題を保つ。', '「無効なPenpa URLです」と表示。問題を保持した。', [original]);
  await text('閉じる').click();
  assert.deepEqual(JSON.parse(await master()).state, JSON.parse(raw).state);
});

suite('share', '/master', async ({ page, title, button, tap, record, master, save, text }) => {
  await button('問題').click();
  await button('塗り').click();
  await tap(60, 60);
  const raw = await master();
  assert.equal(elements(raw, 'problem', 'surfaces').length, 1);
  await title('URLで共有').click();
  await text('URLをクリップボードにコピーしました').waitFor();
  const copy = await page.evaluate(() => window.qaCopied);
  const url = new URL(copy);
  assert(url.origin === offlineOrigin && url.pathname === '/master' && url.searchParams.has('p'));
  const problem = save('share-input.json', raw);
  await record('IO-06', '共有URLを作る', '問題を1マス塗り、コピーが成功する模擬環境で「URLで共有」アイコンを押す。',
    '盤面を含むURLを作り、コピー成功を表示する。', '盤面を含むURLとコピー成功の通知を確認した。実機のクリップボードは使用していない。', [problem]);
  await page.evaluate(() => localStorage.clear());
  await page.goto(copy);
  await page.locator('.surface-layer-problem > *').first().waitFor({ state: 'attached' });
  const restored = await master();
  assert.deepEqual(JSON.parse(restored).state, JSON.parse(raw).state);
  await record('IO-07', '共有URLから復元', '保存済みデータのない状態で、先ほど作った共有URLを開く。',
    '元の問題が1マスの塗りを含めて復元される。', '問題と解答のデータは元の盤面と一致した。', [problem, save('restored.json', restored)]);
}, { clipboard: 'ok' });

suite('clipboard', '/master', async ({ page, button, tap, title, record, master, save }) => {
  await button('問題').click();
  await button('塗り').click();
  await tap(100, 60);
  const content = await master();
  await title('URLで共有').click();
  const manual = page.getByRole('dialog', { name: 'URLをコピーできませんでした' });
  const url = manual.getByRole('textbox', { name: '共有URL' });
  await manual.waitFor();
  const value = await url.inputValue();
  assert(new URL(value).searchParams.has('p'));
  assert(await url.evaluate(field => field.readOnly && field.selectionStart === 0 && field.selectionEnd === field.value.length));
  await record('IO-08', '共有URLのコピー拒否',
    '1マスを塗り、書き込みを拒否する模擬環境で「URLで共有」を押す。選択中のURLを確認して「再コピー」を押す。',
    '拒否されたことを知らせてURLを表示する。権限が得られたら同じURLをコピーでき、盤面も変わらない。',
    '手動用のURL全体が選択された。許可後の再コピーで同じURLを取得し、閉じた後も盤面は一致した。',
    [save('share-input.json', content)]);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { async writeText(text) { window.qaCopied = text; } },
    });
  });
  await button('再コピー', manual).click();
  const done = page.getByRole('dialog', { name: 'URLをコピーしました' });
  await done.waitFor();
  assert.equal(await page.evaluate(() => window.qaCopied), value);
  await button('閉じる', done).click();
  assert.deepEqual(JSON.parse(await master()).state, JSON.parse(content).state);
});


suite('print', '/svg-export/', async ({ page, button, save, record, download }) => {
  const grid = page.locator('#problem-grid path');
  await grid.first().waitFor({ state: 'attached' });
  assert.equal(await grid.count(), 180);
  assert(await button('解答入り').isDisabled());
  await record('OUT-01', '印刷用の初期盤面', '画像・PDF出力を開く。', '10×10の空盤を表示し、解答入りを選べない。',
    '内罫180本の10×10盤を表示。解答入りは無効。');
  const input = readFileSync('e2e/fixtures/penpa-loop.url.txt');
  const link = save('loop-url.txt', input);
  await page.locator('#sx-url').fill(input.toString().trim());
  await button('読み込む').click();
  await page.locator('#solution-edge path').first().waitFor({ state: 'attached' });
  assert.equal(await page.locator('#solution-edge path').count(), 1);
  await record('OUT-02', 'Penpa+ URLの読込', '添付のループ問題のURLを貼り付けて「読み込む」を押す。',
    '問題と解答を重ねて表示する。', '解答線を連続した1本のパスとして表示した。', [link]);
  await page.locator('#problem-label g[data-edit]').filter({ hasText: /^A$/ }).click();
  assert.equal(await page.locator('#problem-letters text').textContent(), 'A');
  await page.getByLabel('マスの一辺').fill('10');
  await button('線・塗り').click();
  await page.getByLabel('外枠の太さ').fill('1.5');
  await page.getByLabel('連続する線を1本のパスにまとめる').uncheck();
  assert.equal(await page.locator('#solution-edge path').count(), 42);
  assert.equal(await page.locator('#problem-frame path').last().getAttribute('stroke-width'), '1.5');
  await record('OUT-03', '文字の分類と線幅の調整', 'Aをクリック。マスを10 mm、外枠を1.5に変更し、連続線の結合をオフにする。',
    'Aの分類、外枠、解答線の分け方が変わる。', 'Aを文字に移動し、外枠1.5を適用。解答線が42本に分かれた。', [link]);
  const pdf = await download(button('PDFを保存'));
  const data = pdf.toString('latin1');
  const layers = data.match(/\/Type \/OCG\b/g)?.length;
  assert(data.startsWith('%PDF-') && data.includes('/OCProperties') && layers === 2);
  await button('基本').click();
  await record('OUT-04', '問題と解答をPDFに出力', '解答入りのまま「PDFを保存」を押す。',
    'PDFに問題と解答の2レイヤーを保存する。', '出力ファイルに2レイヤーと表示制御用の情報を確認した。', [link, save('solution.pdf', pdf)]);
  await button('問題のみ').click();
  assert.equal(await page.locator('#solution').count(), 0);
  const svg = await download(button('SVG'));
  const xml = svg.toString();
  assert(xml.includes('width="104mm"') && xml.includes('<text') && !/solution|data-edit|penpa-edit/.test(xml));
  await record('OUT-05', '問題だけをSVGに出力', '「問題のみ」を選び、SVGを保存する。マスの一辺は10 mm。',
    '解答と編集用属性を除き、文字を残す。', '幅104 mmのSVGに文字を保持。解答と編集用属性は含まれなかった。',
    [link, save('problem.svg', svg)]);
  const settings = await download(button('設定を保存'));
  assert(Object.keys(JSON.parse(settings.toString())).length);
  await button('初期化').click();
  assert.notEqual(await page.getByLabel('マスの一辺').inputValue(), '10');
  await page.locator('input[type=file]').setInputFiles({ name: 'settings.json', mimeType: 'application/json', buffer: settings });
  await expect(page.getByLabel('マスの一辺')).toHaveValue('10');
  await button('文字').click();
  await record('OUT-06', '書き出し設定の復元', '設定を保存し、初期化してから同じJSONを読み込む。',
    'マスの一辺が保存時の10 mmに戻る。', '初期化で値が変わり、再読込で10 mmに戻った。', [save('settings.json', settings)]);
});
