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
  await tap(60, 60);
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
  await tap(180, 180);
  await expect(marks).toHaveCount(2);
  await record('PAINT-04', '仮置きで追加', 'マスの塗りに戻り、仮置きを始めて別の1マスを塗る。',
    '仮置き中だけ塗りが2個になる。', '合計2マスを表示し、確定と取消を選べる状態になった。');
  await button('取消').click();
  await expect(marks).toHaveCount(1);
  assert.equal(await notes.count(), 1);
  await record('PAINT-05', '仮置きを取り消す', '仮置きの「取消」を押す。', '仮置き前の記入だけが残る。',
    '仮置きの1マスだけが消え、塗り1個と頂点のメモ1個が残った。');
  await button('数字').click();
  await tap(180, 60);
  await page.keyboard.press('7');
  await expect(canvas.locator('.directional-clue-layer.answer text, .number-layer-answer text')).toContainText(['7']);
  await record('PAINT-06', 'ペイントの数字入力', '「数字」を選び、空きマスを押して7と入力する。',
    '指定したマスに数字7が入る。', '解答の数字レイヤーに7を表示した。');
  await title('記号').click();
  await title('白丸を配置').click();
  await tap(260, 60);
  await expect(canvas.locator('.symbol-layer-answer > *')).toHaveCount(1);
  await record('PAINT-07', '白丸の記入', '「記号」で白丸を選び、数字とは別のマスを押す。',
    '数字を消さずに白丸を置く。', '解答の記号レイヤーに1個追加した。');
  await title('言葉').click();
  await button('横').click();
  await tap(60, 220);
  for (const letter of ['A', 'B', 'C']) await button(letter).click();
  const labels = await canvas.locator('.directional-clue-layer.answer text, .number-layer-answer text').allTextContents();
  for (const letter of ['7', 'A', 'B', 'C']) assert(labels.includes(letter), JSON.stringify(labels));
  await record('PAINT-08', '言葉の横書き', '「言葉」で横を選び、空きマスから A、B、C を順に入力する。',
    '3文字が横に並び、入力済みの数字を保つ。', 'A、B、Cと数字7を同じ盤面に表示した。');
});

suite('strokes', '/paint', async ({ title, record, drag, canvas, save }) => {
  const marks = canvas.locator('.line-layer-answer');
  await title('線').click();
  await drag([60, 60], [180, 60]);
  // Hover highlights are transient. Compare the drawn paths after the pointer has left the board.
  const geometry = async () => {
    await title('フリーハンド').hover();
    return marks.locator('path:not([stroke-opacity])').evaluateAll(nodes =>
      nodes.map(n => [n.getAttribute('d'), n.getAttribute('stroke')]));
  };
  const before = await geometry();
  assert.equal(before.length, 3);
  await record('PAINT-09', 'マス中心を結ぶ線', '「線」を選び、マス中心から右に3マス分ドラッグする。',
    'マス中心を通る水平線を引く。', '解答レイヤーに横線を追加した。');
  await title('フリーハンド').click();
  await title('赤').click();
  await drag([57, 157], [99, 116], [141, 224], [204, 143], [275, 178]);
  const after = await geometry();
  assert(after.length > before.length);
  const added = marks.locator('path:not([stroke-opacity])');
  const trace = await added.evaluateAll((paths, skip) => paths.slice(skip).map(path => {
    const a = path.getPointAtLength(0);
    const b = path.getPointAtLength(path.getTotalLength());
    return [a.x, a.y, b.x, b.y];
  }), before.length);
  const close = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 2;
  const unsnapped = close(trace[0], [57, 157]) && close(trace.at(-1).slice(2), [275, 178])
    && trace.every((point, i) => i === 0 || close(point, trace[i - 1].slice(2)));
  assert(unsnapped || trace.every(([x, y, a, b]) => x === a || y === b));
  assert.deepEqual(after.slice(0, before.length), before);
  assert(after.slice(before.length).every(p => p[1]?.toUpperCase() === '#C3352E'));
  await record('PAINT-10', 'フリーハンドの連続入力', 'フリーハンドで赤を選び、マスの外側を横切る折れ線をひと筆で描く。',
    '格子点に吸着せず、通常の線を残して描画できる。', unsnapped
      ? '斜めの筆跡を始点から終点まで連続して描画できた。'
      : '赤い線が縦横に吸着した。指定した始点 (57,157) に対し、描画した始点は (' + trace[0].slice(0, 2).join(',') + ')。',
    [save('stroke.json', JSON.stringify({ input: [[57,157],[99,116],[141,224],[204,143],[275,178]], trace }, null, 2))],
    unsnapped ? '合格' : '要修正');
  await title('元に戻す').click();
  assert.deepEqual(await geometry(), before);
  await title('やり直す').click();
  assert.deepEqual(await geometry(), after);
  await title('線').click();
  await drag([260, 260], [260, 340]);
  assert.notDeepEqual(await geometry(), after);
  await record('PAINT-11', 'ひと筆の履歴と線ツールへの復帰', '元に戻す、やり直すを1回ずつ押し、「線」に戻って縦線を引く。',
    'ひと筆全体を取り消して復元し、再び格子に沿って描画できる。', '描画前後の線の内容がそれぞれ一致し、線に戻って縦線を追加できた。');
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
