import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { elements, suite } from './registry.mjs';

suite('layers', '/master', async ({ page, button, title, tap, save, record, master, upload }) => {
  await button('問題').click();
  await button('数字').click();
  await title('矢印数字').click();
  await tap(60, 60);
  await page.keyboard.press('5');
  const clues = page.locator('.directional-clue-layer.problem text');
  await clues.first().waitFor({ state: 'attached' });
  assert.deepEqual(await clues.allTextContents(), ['5']);
  const clue = save('problem.json', await master());
  await record('ED-01', '問題レイヤーの数字', 'マスターで「問題」「数字」「矢印数字」を選び、左上付近のマスに5を入力する。',
    '問題に数字5を1個表示する。', '矢印数字のレイヤーに5を1個表示し、JSONに保存した。', [clue]);
  await button('解答').click();
  await button('塗り').click();
  await tap(100, 60);
  const marks = page.locator('.surface-layer-answer > *');
  await marks.first().waitFor({ state: 'attached' });
  const raw = await master();
  assert.equal(elements(raw, 'answer', 'surfaces').length, 1);
  assert.equal(elements(raw, 'problem', 'numbers')[0].value, '5');
  const answer = save('answer.json', raw);
  await record('ED-02', '問題と解答の分離', '「解答」「塗り」を選んで、5の右隣を1マス塗る。',
    '数字は問題に残り、塗りは解答だけに加わる。', '問題の数字1個、解答の塗り1マスを別のレイヤーに記録した。', [clue, answer]);
  await title('元に戻す (Ctrl+Z)').click();
  assert.equal(await marks.count(), 0);
  assert.deepEqual(await clues.allTextContents(), ['5']);
  await record('ED-03', '取り消し', '直前の塗りを「元に戻す」で取り消す。',
    '解答の塗りだけが消える。', '塗りは0マスになり、問題の5は残った。', [answer]);
  await title('やり直す (Ctrl+Y)').click();
  await marks.first().waitFor({ state: 'attached' });
  assert.deepEqual(JSON.parse(await master()).state, JSON.parse(raw).state);
  await button('問題').click();
  await expect(marks).toHaveCount(1);
  await record('ED-04', 'やり直し', '「やり直す」を押してJSONを比較し、問題レイヤーに戻る。',
    '元の問題と解答を復元する。', '取り消し前の全レイヤーと一致した。', [answer]);
  await page.waitForFunction(() => {
    const state = JSON.parse(localStorage.getItem('puzzlekit_autosave') || '{}').state;
    return state && Object.values(state.answer.surfaces).length === 1 && Object.values(state.problem.numbers)[0]?.value === '5';
  });
  await page.reload();
  await marks.first().waitFor({ state: 'attached' });
  assert.deepEqual(await clues.allTextContents(), ['5']);
  await record('ED-05', '自動保存と復元', '数字と塗りを入力し、自動保存後に再読み込みする。',
    '問題と解答を復元する。', '画面上に問題の数字5と解答の塗りが復元された。', [answer]);
  await button('解答').click();
  await button('塗り').click();
  await tap(140, 60);
  assert.equal(elements(await master(), 'answer', 'surfaces').length, 2);
  await upload(title('開く (Ctrl+O)'), 'case.json', raw);
  await expect(marks).toHaveCount(1);
  const reopened = JSON.parse(await master());
  for (const key of ['grid', 'state', 'topologySettings', 'constraintSettings'])
    assert.deepEqual(reopened[key], JSON.parse(raw)[key]);
  await record('ED-06', 'JSON保存と読込', '塗りを2マスに増やし、保存しておいた1マスのJSONを「開く」で読み直す。',
    'グリッド、問題と解答、形状、制約を保持する。', '再保存した4項目が入力と一致した。', [answer]);
});

suite('crop', '/master', async ({ page, title, button, save, record, master, upload, tap }) => {
  const fixture = readFileSync(new URL('../../e2e/fixtures/legacy-grid-crop.json', import.meta.url));
  const initial = save('legacy-grid.json', fixture);
  const marks = page.locator('.surface-layer-answer > *');
  const resize = async cols => {
    for (const label of ['問題', '盤面', '盤面形状', 'プリセット']) await button(label).click();
    await page.getByText('列数', { exact: true }).locator('..').getByRole('spinbutton').fill(String(cols));
    await button('適用').click();
    await button('解答').click();
  };
  await upload(title('開く (Ctrl+O)'), initial, fixture);
  await button('解答').click();
  await button('塗り').click();
  await tap(80, 80);
  await expect(marks).toHaveCount(1);
  const keep = elements(await master(), 'answer', 'surfaces');
  assert.equal(keep.length, 1);
  await tap(200, 40);
  await expect(marks).toHaveCount(2);
  const before = await master();
  assert.equal(JSON.parse(before).topologySettings.useTopology, false);
  assert.equal(elements(before, 'answer', 'surfaces').length, 2);
  const painted = save('painted-5x5.json', before);
  await resize(3);
  await expect(marks).toHaveCount(1);
  const after = await master();
  assert.equal(JSON.parse(after).grid.cols, 3);
  assert.deepEqual(elements(after, 'answer', 'surfaces'), keep);
  const cropped = save('cropped-5x3.json', after);
  await record('GRID-06', '従来形式の盤面を縮小して保存',
    'legacy-grid.json を開き、解答の2行2列と1行5列を塗る。問題の盤面形状で列数を3にして適用し、解答を保存する。',
    '2行2列の塗りだけを画面と保存ファイルの両方に残す。',
    '5行3列。表示もJSONも1マスで、2行2列の塗りが元のまま残った。', [initial, painted, cropped]);
  await title('元に戻す (Ctrl+Z)').click();
  await expect(marks).toHaveCount(2);
  const undo = await master();
  assert.equal(JSON.parse(undo).grid.cols, 5);
  assert.deepEqual(JSON.parse(undo).state, JSON.parse(before).state);
  await record('GRID-07', '取り消しで盤面と塗りを復元',
    '5行5列から3列に縮めた直後に「元に戻す」を1回押す。',
    '元の5列と2か所の塗りが一緒に戻る。', '5行5列に戻り、問題と解答の全データが縮小前と一致した。',
    [painted, cropped, save('undo-5x5.json', undo)]);
  await title('やり直す (Ctrl+Y)').click();
  await expect(marks).toHaveCount(1);
  assert.deepEqual(JSON.parse(await master()).state, JSON.parse(after).state);
  await title('元に戻す (Ctrl+Z)').click();
  await expect(marks).toHaveCount(2);
  await upload(title('開く (Ctrl+O)'), cropped, after);
  await expect(marks).toHaveCount(1);
  await resize(5);
  await expect(marks).toHaveCount(1);
  const grown = await master();
  assert.equal(JSON.parse(grown).grid.cols, 5);
  assert.equal(JSON.parse(grown).topologySettings.useTopology, false);
  assert.deepEqual(elements(grown, 'answer', 'surfaces'), keep);
  await record('GRID-08', '再読込後に拡張しても塗りが復活しない',
    '「やり直す」で縮小結果を確認する。いったん元に戻し、保存した cropped-5x3.json を開いて列数を5に増やす。',
    '2行2列の塗りは残り、1行5列は空白のまま。', 'やり直し後のデータは縮小時と一致。再読込して5列に広げた画面とJSONの塗りは2行2列だけだった。',
    [cropped, save('grown-5x5.json', grown)]);
});

suite('geometry', '/master', async ({ page, title, button, save, record, master, canvas }) => {
  await title('新規作成 (Ctrl+N)').click();
  const dialog = page.getByRole('dialog', { name: '新規作成', exact: true });
  const dims = dialog.locator('input[type=number]');
  await dims.nth(0).fill('5');
  await dims.nth(1).fill('7');
  await record('GRID-01', '縦と横が異なる新規盤面', 'マスターで新規作成を開き、正方形を選んで5行7列と入力する。',
    '行数と列数を別々に指定できる。', '行数に5、列数に7を設定した。');
  await button('作成', dialog).click();
  await dialog.waitFor({ state: 'hidden' });
  const grid = await master();
  const draft = JSON.parse(grid).grid;
  assert.equal(draft.rows, 5);
  assert.equal(draft.cols, 7);
  const base = save('grid-5x7.json', grid);
  await record('GRID-02', '長方形の保存', '「作成」を押してJSONを保存する。', '指定した5行7列を維持する。',
    '保存した盤面は5行7列。縦横の取り違えはない。', [base]);
  if (!await button('盤面スタイル').isVisible()) await button('盤面').click();
  await button('盤面スタイル').click();
  await button('点線').click();
  await button('二重').click();
  const styled = await master();
  assert.equal(JSON.parse(styled).grid.gridStyle, 'dashed');
  assert.equal(JSON.parse(styled).grid.frameStyle, 'double');
  const styledFile = save('grid-style.json', styled);
  await record('GRID-03', '罫線と外枠のスタイル', '盤面スタイルから内罫を点線、外枠を二重にする。',
    '内側と外側の線種を別々に反映する。', '外枠と内罫の表示が変わり、設定を保存できた。', [base, styledFile]);
  const drawing = canvas.locator('[data-board-coordinates]');
  const rotation = () => drawing.getAttribute('transform');
  const original = await rotation();
  await button('盤面を+15°回転').click();
  assert.notEqual(await rotation(), original);
  await record('GRID-04', '盤面を15度回転', '盤面スタイルで「+15°」を押す。', '盤面全体の角度を変える。',
    '描画領域に回転を適用した。', [styledFile, save('grid-rotated.json', await master())]);
  await button('0°に戻す').click();
  assert.equal(await rotation(), original);
  await title('拡大 (Ctrl++)').click();
  const zoom = await title('実際のサイズ (100%) (Ctrl+0)').innerText();
  assert(parseFloat(zoom) > 100);
  await record('GRID-05', '角度を戻して拡大表示', '「0°に戻す」を押し、上部の拡大ボタンを1回押す。',
    '元の向きに戻り、100%より拡大して表示する。', '元の向きと一致。倍率は' + zoom + '。', [styledFile]);
});


suite('special', '/master', async ({ page, button, title, master, record, save, drag, canvas }) => {
  await button('問題').click();
  await button('特殊').click();
  const paths = canvas.locator('.special-layer-problem path');
  const annotated = async name => {
    const buffer = await master();
    return { state: JSON.parse(buffer).state.problem, file: save(name + '.json', buffer) };
  };
  await title('サーモ').click();
  await drag([60, 60], [180, 60], [180, 100]);
  await expect(paths).toHaveCount(1);
  const first = await annotated('thermo');
  const list = Object.values(first.state.specials);
  assert.equal(list[0].type, 'thermo');
  assert.equal(list[0].points.length, 5);
  await record('DRAW-01', 'サーモの折れ曲がり', '問題レイヤーの「特殊」でサーモを選ぶ。2行2列から右へ3マス、下へ1マス動かす。',
    '始点を含め5マスを通るサーモができる。', '5点を順に結ぶサーモを1個記録した。', [first.file]);
  await title('矢印').click();
  await drag([60, 140], [220, 140]);
  await expect(paths).toHaveCount(2);
  const second = await annotated('arrow');
  const arrow = state => Object.values(state.specials).find(item => item.type === 'arrow');
  assert.equal(arrow(second.state).points.length, 5);
  await record('DRAW-02', '矢印の追加', 'サーモを残し、「矢印」で4行2列から右へ4マス引く。',
    'サーモと矢印を別の図形として保持する。', '矢印1個とサーモ1個を表示した。', [first.file, second.file]);
  const picker = page.getByRole('combobox').first();
  await picker.selectOption({ index: 1 });
  await button('先端を短縮').click();
  const third = await annotated('shorter');
  assert.deepEqual(arrow(third.state).points, arrow(second.state).points.slice(0, -1));
  assert.deepEqual(Object.values(third.state.specials).find(item => item.type === 'thermo'), list[0]);
  await record('DRAW-03', '矢印の先端を短くする', '編集する図形で矢印を選び、「先端を短縮」を1回押す。',
    '矢印の先端だけを1マス短くする。', '矢印は5点から4点に短縮。サーモの順序と位置を保った。', [second.file, third.file]);
  await title('ケージ').click();
  await drag([60, 220], [140, 220], [140, 260]);
  await canvas.locator('.special-layer-problem line').first().waitFor({ state: 'attached' });
  const fourth = await annotated('cage');
  const cages = Object.values(fourth.state.cages);
  assert(cages.length === 1 && cages[0].cells.length === 4);
  await record('DRAW-04', 'ケージで4マスを囲む', '「ケージ」で6行2列から右へ2マス、下へ1マス動かす。',
    '4マスをまとめて囲む。', '4マスで構成されるケージを1個記録した。', [third.file, fourth.file]);
  await title('ボックス線').click();
  await drag([260, 180], [260, 300]);
  await canvas.locator('.boxline-layer-problem polygon').first().waitFor({ state: 'attached' });
  const fifth = await annotated('boxline');
  assert.equal(Object.values(fifth.state.boxLines)[0].cells.length, 4);
  await title('元に戻す (Ctrl+Z)').click();
  assert.deepEqual(JSON.parse(await master()).state.problem, fourth.state);
  await title('やり直す (Ctrl+Y)').click();
  assert.deepEqual(JSON.parse(await master()).state.problem, fifth.state);
  await record('DRAW-05', 'ボックス線と履歴', '「ボックス線」で5行7列から下へ3マス引き、元に戻す、やり直すを1回ずつ押す。',
    '4マスをつなぐ線を1手で戻し、先に置いた図形は保持する。', '追加前、追加後それぞれのJSONの問題レイヤーと一致した。', [fourth.file, fifth.file]);
});

suite('symbols', '/master', async ({ page, button, title, text, master, tap, record, save }) => {
  await button('問題').click();
  await button('記号').click();
  await title('circle-double:', false).click();
  await tap(60, 60);
  await title('格子点').click();
  await title('マス中心').click();
  await tap(140, 100);
  await title('辺の中心').click();
  await title('格子点').click();
  await tap(240, 100);
  const icons = await master();
  const symbols = elements(icons, 'problem', 'symbols');
  assert.deepEqual(symbols.map(s => s.pointType), ['cell', 'vertex', 'edge']);
  const file = save('symbols.json', icons);
  await record('DRAW-06', '記号の配置先', '問題で「記号」の二重丸を選び、マス中心、格子点、辺の中心を1種類ずつ有効にして、1個ずつ置く。',
    '指定した3種類の位置に記号を配置する。', '問題に3個の記号を記録した。', [file]);
  await text('文字').click();
  await title('アルファベット').click();
  await tap(100, 180);
  await button('A').click();
  await button('OK').click();
  const alpha = await master();
  const writing = elements(alpha, 'problem', 'symbols');
  assert.equal(writing.length, 4);
  const values = writing.filter(s => s.symbolType.startsWith('text-alphabet:')).map(s => s.symbolType.slice('text-alphabet:'.length));
  assert.equal(values.length, 1);
  assert.equal(values[0].toUpperCase(), 'A');
  await record('DRAW-07', '文字と記号を併記', '文字のアルファベットを選び、空きマスでAを選択し、OKを押す。',
    '3個の記号と文字を表示する。', '文字「' + values[0] + '」を追加した。', [file, save('letters.json', alpha)]);
  await text('選択').click();
  await button('注記をすべて選択').click();
  await expect(button('選択した注記を削除')).toBeEnabled();
  await record('DRAW-08', '注記の一括選択', '「選択」から「注記をすべて選択」を押す。',
    '配置した記号と文字をまとめて操作できる。', '選択した注記を削除するボタンが有効になった。', ['letters.json']);
  await button('選択した注記を削除').click();
  const empty = await master();
  assert.equal(elements(empty, 'problem', 'numbers').length, 0);
  assert.equal(elements(empty, 'problem', 'symbols').length, 0);
  await title('元に戻す (Ctrl+Z)').click();
  assert.deepEqual(JSON.parse(await master()).state, JSON.parse(alpha).state);
  await record('DRAW-09', '注記を削除して復元', '選択した注記をまとめて削除し、元に戻すを1回押す。',
    '一括で削除し、削除前のすべての印を復元できる。', '文字と記号の記入が各0個になり、取り消すと全レイヤーが元の内容に戻った。', ['letters.json', save('empty.json', empty)]);
});
