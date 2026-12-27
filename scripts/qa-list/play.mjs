import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { checkVerdict } from './verdict.ts';
import { suite } from './registry.mjs';

suite('play', '/play', async ({ page, canvas, button, text, input, record, save, tap }) => {
  const entry = JSON.parse(input('nurikabe', 'check'));
  const link = save('nurikabe-url.txt', entry.url);
  const answer = save('answer.json', input('nurikabe', 'answer'));
  const changed = save('changed.json', input('nurikabe', 'changed'));
  await button('URLからインポート').click();
  const url = page.getByPlaceholder(/puzz\.link/);
  await url.fill(entry.url);
  await button('インポート', page.locator('form').filter({ has: url })).click();
  await text('パズルをインポートしました！').waitFor();
  await text('閉じる').click();
  await expect(page.getByRole('combobox').first()).toHaveValue('nurikabe');
  const clues = canvas.locator('.number-layer-problem text, .directional-clue-layer.problem text');
  await expect(clues).toHaveCount(4);
  const printed = await clues.allTextContents();
  const shades = canvas.locator('.surface-layer-answer > *');
  await expect(shades).toHaveCount(0);
  await record('PLAY-01', 'プレイヤーで問題を開く', 'プレイ画面で「URLからインポート」を選び、添付のURLを貼り付ける。',
    'ぬりかべを選択し、問題の数字4個を読み込む。', '数字4個、黒マス0個でプレイできる状態になった。', [link]);
  await button('黒マス').click();
  const paint = (row, col) => tap(col * 40 - 20, row * 40 - 20);
  await paint(1, 3);
  await expect(shades).toHaveCount(1);
  await button('仮置き開始').click();
  await paint(1, 4);
  await button('仮置き開始').click();
  await paint(1, 5);
  await expect(shades).toHaveCount(3);
  await text('段階: 2').waitFor();
  await record('PLAY-02', '2段階の仮置き', '1行3列を黒く塗り、仮置き開始、右隣を塗る、の順に2回繰り返す。',
    '2段階目に進み、計3マスの塗りを表示する。', '仮置きの段階は2。黒マスは合計3個。', [link]);
  await button('取消').click();
  await expect(shades).toHaveCount(2);
  await text('段階: 1').waitFor();
  await record('PLAY-03', '直近の仮置きだけ取り消す', '仮置き2段階目で「取消」を1回押す。',
    '最初の2マスが残り、1段階目に戻る。', '黒マスが3個から2個に戻り、段階1を表示した。', [link]);
  await button('確定').click();
  await expect(button('確定')).toBeDisabled();
  await expect(shades).toHaveCount(2);
  await record('PLAY-04', '仮置きの確定', '1段階目を確定し、残った黒マスの数を確認する。',
    '仮置きを終了し、2個の黒マスが残る。', '確定が無効に戻り、2マスの塗りを保持した。', [link]);
  await button('元に戻す').click();
  const before = await shades.count();
  await button('やり直す').click();
  const after = await shades.count();
  assert.equal(await button('確定').isDisabled(), true);
  const ok = before === 1 && after === 2;
  await record('PLAY-05', '仮置きを取り消した後の履歴', '2段階目だけを取り消し、1段階目を確定した後、元に戻す、やり直すの順に1回ずつ押す。',
    '黒マスが2→1→2と変化する。取り消した2段階目の黒マスは復活しない。',
    '黒マス数は2→' + before + '→' + after + '。' + (ok ? '確定した状態に復帰した。' : '取り消した手が履歴に残った。'),
    [link], ok ? '合格' : '要修正');
  // These are the visible marks in this fixture, in row order. No search is performed.
  const pattern = ['..###', '.#..#', '.####', '.#.#.', '###..'];
  await button('解答レイヤーをクリア').click();
  await expect(shades).toHaveCount(0);
  for (let row = 0; row < 5; row++) for (let col = 0; col < 5; col++) {
    if (pattern[row][col] === '#' && (row !== 0 || col !== 2)) await paint(row + 1, col + 1);
  }
  await expect(shades).toHaveCount(13);
  await button('解答をチェック').click();
  await checkVerdict(page, '不正解');
  const detail = entry.changed.errors[0].ja;
  await page.getByText(detail).first().waitFor();
  await record('PLAY-06', '誤答を検出', '解答を一度クリアし、添付の変更例どおり13マスを手で塗って「解答をチェック」を押す。',
    '1行3列が空いた状態では、同じ島の複数の数字を指摘する。', '不正解と判定。「' + detail + '」と表示した。', [link, changed]);
  await text('閉じる').click();
  await paint(1, 3);
  await expect(shades).toHaveCount(14);
  await button('解答をチェック').click();
  await checkVerdict(page, '正解です！');
  await record('PLAY-07', '正答を手で完成', '1行3列を黒く塗り「解答をチェック」を押す。判定を閉じてもう一度チェックする。',
    '黒マス14個で完成。初回と2回目に正答の表示が1件ずつ出る。', '初回は「正解です！」、2回目は「正解!」を1件ずつ表示した。画像は初回。', [link, changed, answer]);
  await text('閉じる').click();
  await button('解答をチェック').click();
  await checkVerdict(page, '正解!');
  await text('閉じる').click();
  await button('解答レイヤーをクリア').click();
  await expect(shades).toHaveCount(0);
  assert.deepEqual(await clues.allTextContents(), printed);
  await button('白マス').click();
  await record('PLAY-08', '解答だけをクリア', '完成した状態で通知を閉じ、「解答レイヤーをクリア」を押して白マスを選ぶ。',
    '解答を消し、問題の数字はすべて保持する。', '黒マス0個。残った数字4個は開始時の値と一致した。', [link, answer]);
});


const padHeader = page => page.locator('.cursor-move').filter({ hasText: '123' }).first();
async function coveredClues(page, digits) {
  if (!await padHeader(page).isVisible()) return 0;
  const panel = await padHeader(page).locator('..').boundingBox();
  return digits.evaluateAll((elements, panel) => elements.filter(digit => {
    const r = digit.getBoundingClientRect();
    return r.right > panel.x && r.left < panel.x + panel.width && r.bottom > panel.y && r.top < panel.y + panel.height;
  }).length, panel);
}
async function movePad(page, digits) {
  const bounds = await padHeader(page).boundingBox();
  const x = bounds.x + 20, y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 290, y - 105, { steps: 12 });
  await page.mouse.up();
  assert.equal(await coveredClues(page, digits), 0);
}
const sizeEdit = async (page, button, count) => {
  await page.getByRole('combobox').first().selectOption({ label: 'ぬりかべ' });
  await button('グリッド設定').click();
  for (const label of ['行数', '列数']) await page.getByLabel(label, { exact: true }).fill(String(count));
};
const clueList = canvas => canvas.locator('.directional-clue-layer.problem text, .number-layer-problem text');
suite('edit', '/edit', async ({ page, button, canvas, tap, title, text, input, record, save }) => {
  const problem = save('input.json', input('nurikabe'));
  const answer = save('answer.json', input('nurikabe', 'answer'));
  await sizeEdit(page, button, 5);
  await expect(page.getByLabel('行数', { exact: true })).toHaveValue('5');
  await expect(page.getByLabel('列数', { exact: true })).toHaveValue('5');
  await record('EDIT-01', '作問のプリセットと大きさ', '編集画面のプリセットにぬりかべを選び、グリッド設定で行数と列数に5を入れる。',
    '5×5を指定して作問できる。', '行数と列数を5に設定できた。');
  await button('適用').click();
  await title('セルに数字を入力').click();
  const expected = ['5', '2', '1', '3'];
  for (const [i, pos] of [[60, 20], [100, 60], [100, 140], [140, 180]].entries()) {
    await tap(...pos);
    await page.keyboard.press('Backspace');
    await page.keyboard.press(expected[i]);
  }
  const clues = clueList(canvas);
  await expect(clues).toHaveCount(4);
  assert.deepEqual(await clues.allTextContents(), expected);
  await record('EDIT-02', 'ぬりかべの数字を手で入力', '「適用」で作成し、問題の数字を選ぶ。各マスを押し、初期値を消して1行2列に5、2行3列に2、4行3列に1、5行4列に3を入れる。',
    '標準例題と同じ5×5の問題を作成できる。', '問題に5、2、1、3の数字を表示した。', [problem]);
  await title('問題レイヤーを表示').click();
  await expect(clues.first()).not.toBeVisible();
  await record('EDIT-03', '問題の表示を一時的に隠す', '問題の横の目のアイコンを押す。', '数字を表示しない。', '4個の数字が非表示になった。', [problem]);
  await title('問題レイヤーを表示').click();
  await expect(clues).toHaveCount(4);
  await button('解答').click();
  await title('セルを黒く塗る').click();
  await tap(100, 20);
  const shades = canvas.locator('.surface-layer-answer > *');
  await expect(shades).toHaveCount(1);
  assert.deepEqual(await clues.allTextContents(), expected);
  await record('EDIT-04', '作問中の解答入力', '問題の表示を戻し、解答に切り替える。黒マスで1行3列を押す。',
    '問題の数字を消さず、解答を1マスだけ塗る。', '数字4個と解答の黒マス1個を表示した。', [problem]);
  await title('元に戻す').click();
  await expect(shades).toHaveCount(0);
  await button('問題').click();
  await title('問題レイヤーをクリア').click();
  await expect(clues).toHaveCount(0);
  await title('元に戻す').click();
  assert.deepEqual(await clues.allTextContents(), expected);
  await record('EDIT-05', '問題のクリアと取り消し', '直前の解答を取り消して問題レイヤーに戻る。問題をクリアし、元に戻すを押す。',
    '数字4個を一度に消し、一度で復元する。', '問題の数字は4→0→4。復元した値も一致した。', [problem]);
  await title('解く').click();
  await text('解決').waitFor({ timeout: 60_000 });
  await canvas.locator('.solver-layer').waitFor();
  const blocked = await coveredClues(page, clues);
  if (blocked) await movePad(page, clues);
  await record('EDIT-06', '作った問題を自動で解く', '入力した5×5のぬりかべで「解く」を押す。数字パッドが重なれば見出しを横にドラッグして移動する。',
    'solver-kitが解答し、問題を残して解答を重ねる。', '「解決」と表示し、解答を専用のレイヤーに描画した。', [problem, answer]);
});

suite('impossible', '/edit', async ({ page, button, canvas, title, text, save, record, tap }) => {
  await sizeEdit(page, button, 2);
  await button('適用').click();
  await title('セルに数字を入力').click();
  for (const pos of [[20, 20], [60, 20], [20, 60], [60, 60]]) await tap(...pos);
  assert.deepEqual(await clueList(canvas).allTextContents(), ['1', '1', '1', '1']);
  await title('解く').click();
  await text('解が存在しません').waitFor({ timeout: 60_000 });
  await expect(canvas.locator('.solver-layer')).toHaveCount(0);
  const obstructed = await coveredClues(page, clueList(canvas));
  const example = save('impossible-url.txt', 'https://puzz.link/p?nurikabe/2/2/1111');
  await record('EDIT-08', '解答時の数字パッドの位置', '2×2のぬりかべの全マスに1を入れ、数字の道具を使った直後に「解く」を押す。',
    'ソルバーの結果と問題の数字4個を同時に見られる。', obstructed
      ? '数字パッドが数字' + obstructed + '個に重なった。見出しを横にドラッグすれば確認できる。'
      : '問題の数字4個は数字パッドに隠れなかった。', [example], obstructed ? '要修正' : '合格');
  if (obstructed) await movePad(page, clueList(canvas));
  await record('EDIT-07', '解のない問題', 'ぬりかべを2×2で作り、4マス全部に1を入れて「解く」を押す。数字パッドが重なれば横に動かす。',
    '隣り合う1を分離できないため、解なしと判定する。', '「解が存在しません」と表示し、解答は描画しなかった。',
    [example]);
});
