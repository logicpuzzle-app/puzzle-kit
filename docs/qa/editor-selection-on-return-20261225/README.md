# 作問に戻ったときのヒント入力欄

[Issue #520](https://github.com/logicpuzzle-app/puzzle-kit/issues/520) の確認記録です。Black hole Tapa の例題1で、解答から作問に戻った直後に数字ツールの選択が残るかを調べました。

開発サーバーでは、記号ツールから数字ツールへ戻った後に、古いツールの処理が繰り返されることがありました。処理の対象が現在のツールと一致するときだけ選択を解除します。数字から記号に切り替えた場合は従来どおり解除します。

## 同じ例題での比較

各画像は「解く」から「終了」で戻った画面です。修正前は「ヒントを入れるマスを選んでください」と表示されています。修正後は左上にカーソルがあり、ヒントを入力できます。選択位置は数字ツールの初期位置です。「12」のマスを選び直す変更はありません。横向きの画面では右の操作欄を入力フォームまでスクロールしました。

| モバイル版WebKit　568 × 320 | 修正前 `1ce07a7b` | 修正後 `dfc9ba7f` |
| --- | --- | --- |
| 日本語 | ![入力欄の代わりにマスを選ぶ案内](./before-ja-mobile.png) | ![左上の枠とヒントの入力欄、適用ボタン](./after-ja-mobile.png) |
| English | ![A prompt to select a cell](./before-en-mobile.png) | ![The first cell is selected and the clue can be applied](./after-en-mobile.png) |

| PC版Chromium　1200 × 830 | 修正前 | 修正後 |
| --- | --- | --- |
| 日本語 | ![画面下はマスを選ぶ案内のみ](./before-ja-desktop.png) | ![盤面の左上に枠があり、下にヒント入力欄](./after-ja-desktop.png) |
| English | ![The board has no number cursor](./before-en-desktop.png) | ![A number cursor and the clue editor are present](./after-en-desktop.png) |

## 再現と確認

1. Tapa の例題集を入れ、`npm run dev -- --config vite.qa.config.ts` で起動します。`/rules/?rule=tapa-blackhole` から例題1を解答画面で開きます。
2. 上段の左から3マス目にブラックホールを置いて白マスの道具を選びます。作問に切り替えて「12」のマスを選ぶと、入力欄に `12` が入ります。
3. 解答に切り替えてから再び作問へ戻ります。盤面を押し直さずにヒントの入力欄があることを確認します。「解く」で4個のブラックホールを確認し、「終了」で作問に戻ります。
4. 修正後の画像を撮影した後、空欄に `1,2` と入力してヒントを適用し、取り消しました。元の「12」とブラックホールの記号は残りました。

修正前の開発版では、既存の操作テストがPC版Chromiumで3回とも失敗しました。配布ビルドでは同じテストが2回とも成功しました。今回の現象は開発時の StrictMode で確認したものです。

- [単体テスト](../../../src/test/editorNumberSelection.test.tsx) は例題集なしで作問画面を開き、数字ツールが選んだセルを確認します。修正前は選択が空になり失敗しました。修正後は関連する8ファイルの63件が成功しました。
- [操作テスト](../../../e2e/rule-compact-board.spec.ts) は解答から作問に戻った直後と「解く」からの終了後の両方で入力可否を調べます。PCとモバイルのChromium・WebKitで2件ずつ、開発版で3周、配布版で1周の計32件が成功しました。モバイルはPlaywrightの端末設定で確認しました。
- 同じ例題集を使用し、表示中の画像とフォントを読み込んでから撮影しました。[画面ごとの結果とファイルの照合値](./evidence.json) に、解答表示の前後での状態を残しています。
