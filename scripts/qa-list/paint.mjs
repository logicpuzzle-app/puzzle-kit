import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { suite } from './registry.mjs';

suite('paint', '/paint', async ({ page, button, title, record, tap, canvas }) => {
  await canvas.waitFor();
  assert(await title('盤面調整').isDisabled());
  const genres = ['塗り', '数字', '記号', '線', '言葉', 'フリーハンド'];
  for (const label of genres) await title(label).first().waitFor();
  await record('PAINT-01', 'ペイントの道具と初期状態', 'ホームからペイントを開く。背景画像をまだ読み込まない。',
    '6種類の道具を表示し、背景画像のない盤面では盤面調整を無効にする。', '6種類を表示。画像なしでは盤面調整を選べなかった。');
  await button('黒マス').click();
  await button('青').click();
  await tap(80, 80);
  const marks = canvas.locator('.surface-layer-answer > *');
  await expect(marks).toHaveCount(1);
  await record('PAINT-02', '色を指定してマスを塗る', '「黒マス」と青の色見本を選び、左上付近のマスを1回押す。',
    '指定した色でマスを1個塗る。', '解答レイヤーに塗りが1個増えた。');
  await button('頂点').click();
  await tap(100, 100);
  const notes = canvas.locator('.vertex-surface-layer-answer [data-vertex-surface]');
  await expect(notes).toHaveCount(1);
  await expect(marks).toHaveCount(1);
  await record('PAINT-03', '頂点のメモとマスの塗り', '塗りの対象を「頂点」に変更し、格子点を1個塗る。',
    'メモを追加し、マスの塗りを増やさない。', '頂点メモ1個とマスの塗り1個を別々に表示した。');
  await title('元に戻す').click();
  await expect(notes).toHaveCount(0);
  await title('やり直す').click();
  await expect(notes).toHaveCount(1);
  await button('マス').click();
  await button('仮置き開始').click();
  await tap(200, 200);
  await expect(marks).toHaveCount(2);
  await record('PAINT-04', '仮置きで追加', 'マスの塗りに戻り、仮置きを始めて別の1マスを塗る。',
    '仮置き中だけ塗りが2個になる。', '合計2マスを表示し、確定と取消を選べる状態になった。');
  await button('取消').click();
  await expect(marks).toHaveCount(1);
  assert.equal(await notes.count(), 1);
  await record('PAINT-05', '仮置きを取り消す', '仮置きの「取消」を押す。', '仮置き前の記入だけが残る。',
    '仮置きの1マスだけが消え、塗り1個と頂点のメモ1個が残った。');
  await button('数字').click();
  await tap(200, 80);
  await page.keyboard.press('7');
  await expect(canvas.locator('.directional-clue-layer.answer text, .number-layer-answer text')).toContainText(['7']);
  await record('PAINT-06', 'ペイントの数字入力', '「数字」を選び、空きマスを押して7と入力する。',
    '指定したマスに数字7が入る。', '解答の数字レイヤーに7を表示した。');
  await title('記号').click();
  await title('白丸を配置').click();
  await tap(280, 80);
  await expect(canvas.locator('.symbol-layer-answer > *')).toHaveCount(1);
  await record('PAINT-07', '白丸の記入', '「記号」で白丸を選び、数字とは別のマスを押す。',
    '数字を消さずに白丸を置く。', '解答の記号レイヤーに1個追加した。');
  await title('言葉').click();
  await button('横').click();
  await tap(120, 40);
  for (const letter of ['A', 'B', 'C']) await button(letter).click();
  const labels = await canvas.locator('.directional-clue-layer.answer text, .number-layer-answer text').evaluateAll(nodes =>
    nodes.map(n => {
      const p = n.getBBox();
      const matrix = n.closest('[data-board-coordinates]').getScreenCTM().inverse().multiply(n.getScreenCTM());
      const center = new DOMPoint(p.x + p.width / 2, p.y + p.height / 2).matrixTransform(matrix);
      return [n.textContent, Math.round(center.x / 40), Math.round(center.y / 40)];
    }).sort((a, b) => a[2] - b[2] || a[1] - b[1]));
  assert.deepEqual(labels, [['A', 3, 1], ['B', 4, 1], ['C', 5, 1], ['7', 5, 2]]);
  await record('PAINT-08', '言葉の横書き', '「言葉」で横を選び、1行3列から A、B、C を順に入力する。',
    '1行3〜5列に3文字が横に並び、入力済みの数字を保つ。', '1行3〜5列にABC、2行5列に数字7を確認した。');
});

suite('strokes', '/paint', async ({ title, button, record, drag, canvas, save }) => {
  const marks = canvas.locator('.line-layer-answer');
  await title('線').click();
  await drag([80, 80], [200, 80]);
  // Hover highlights are transient. Compare the drawn paths after the pointer has left the board.
  const geometry = async () => {
    await title('フリーハンド').hover();
    return marks.locator('path:not([stroke-opacity])').evaluateAll(nodes =>
      nodes.map(n => [n.getAttribute('d'), n.getAttribute('stroke')]));
  };
  const readTrace = (skip = 0) => marks.locator('path:not([stroke-opacity])').evaluateAll((paths, offset) =>
    paths.slice(offset).map(path => {
      const a = path.getPointAtLength(0);
      const b = path.getPointAtLength(path.getTotalLength());
      return [a.x, a.y, b.x, b.y];
    }), skip);
  const before = await geometry();
  const centers = await readTrace();
  assert.deepEqual(centers, [[80, 80, 120, 80], [120, 80, 160, 80], [160, 80, 200, 80]]);
  await record('PAINT-09', 'マス中心を結ぶ線', '「線」を選び、2行2列の中心から右へ3マス分ドラッグする。',
    'マス中心を通る水平線を引く。', '盤面上の (80,80) から (200,80) まで、マス中心を結ぶ3区間が一致した。',
    [save('centers.json', JSON.stringify({ input: [[80, 80], [200, 80]], centers }))]);
  await title('フリーハンド').click();
  await title('赤').click();
  const input = [[57, 157], [99, 116], [141, 224], [204, 143], [275, 178]];
  await drag(...input);
  const after = await geometry();
  assert(after.length > before.length);
  const trace = await readTrace(before.length);
  const close = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 2;
  assert(close(trace[0], input[0]) && close(trace.at(-1).slice(2), input.at(-1)));
  assert(trace.every((point, i) => i === 0 || close(point, trace[i - 1].slice(2))));
  assert(trace.some(([x, y, a, b]) => x !== a && y !== b));
  assert.deepEqual(after.slice(0, before.length), before);
  assert(after.slice(before.length).every(p => p[1]?.toUpperCase() === '#C3352E'));
  await record('PAINT-10', 'フリーハンドの連続入力', '「フリーハンド」で赤を選び、添付の5点を通る折れ線をひと筆で描く。',
    '格子点に吸着せず、通常の線を残して描画できる。',
    '赤い筆跡が (57,157) から (275,178) まで連続。先に描いた横線も保持した。',
    [save('stroke.json', JSON.stringify({ input, trace }, null, 2))]);
  await title('元に戻す').click();
  assert.deepEqual(await geometry(), before);
  await title('やり直す').click();
  assert.deepEqual(await geometry(), after);
  await title('線').click();
  await button('辺').click();
  await drag([260, 260], [260, 340]);
  const final = await geometry();
  assert.deepEqual(final.slice(0, after.length), after);
  const vertices = await readTrace(after.length);
  assert.deepEqual(vertices, [[260, 260, 260, 300], [260, 300, 260, 340]]);
  await record('PAINT-11', 'ひと筆の履歴と線ツールへの復帰', '元に戻す、やり直すを1回ずつ押し、「線」の「辺」を選んで頂点間に縦線を引く。',
    'ひと筆全体を取り消して復元し、再び格子に沿って描画できる。',
    '取り消しと復元の前後で線が一致。さらに (260,260) から (260,340) に頂点間の2区間を追加した。',
    [save('vertices.json', JSON.stringify({ input: [[260, 260], [260, 340]], vertices }))]);
});

suite('background', '/paint', async ({ page, button, title, record, save, output }) => {
  const pdf = readFileSync(join(process.env.KIT_QA_PRINT ?? join(output, 'print'), 'solution.pdf'));
  const file = save('solution.pdf', pdf);
  const picker = page.locator('input[type="file"][accept*="application/pdf"]');
  await picker.setInputFiles({ name: 'solution.pdf', mimeType: 'application/pdf', buffer: pdf });
  const first = title('1ページ');
  await first.waitFor({ timeout: 45_000 });
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  const size = await first.locator('img').evaluate(async image => {
    await image.decode();
    return [image.naturalWidth, image.naturalHeight];
  });
  assert(size.every(n => n > 0));
  await record('PAINT-12', 'PDFのページ選択', 'ペイントで画像を選択し、出力見本の解答入りPDFを指定する。',
    '先頭のページが選択され、内容をプレビューできる。', '1ページ目を選択。プレビューは' + size.join('×') + ' px。', [file]);
  await button('取り込む').click();
  const background = page.locator('.background-image-layer image').first();
  await expect(background).toHaveAttribute('href', /^data:image\/png;base64,/, { timeout: 45_000 });
  await record('PAINT-13', 'PDFの取り込み', 'プレビューで1ページ目を選び「取り込む」を押す。',
    '選んだページが背景画像になる。', '盤面の背景レイヤーにPDFから変換したPNGを表示した。', [file]);
  await title('盤面調整').click();
  await record('PAINT-14', '盤面の位置合わせ', '背景画像の取込後に「盤面調整」を押す。',
    '背景を残し、盤面の調整を始められる。', '画像を保持した状態で盤面調整に切り替えた。', [file]);
  await title('画像調整', false).click();
  await expect(background).toHaveAttribute('href', /^data:image\/png;base64,/);
  await record('PAINT-15', '画像の位置合わせ', '「画像調整」に切り替える。', '読み込んだ画像を保ち、画像側の調整に切り替わる。',
    '背景のPNGを保って画像調整を表示した。', [file]);
});
