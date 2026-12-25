# 塗りをタップしたときの選択枠

[Issue #522](https://github.com/logicpuzzle-app/puzzle-kit/issues/522) の検証。右のマスをタップした直後に、青緑の枠がどちらのマスにあるかを比較した。いずれも塗られたマスは2個。修正後はどちらの操作でも右のマスに枠が付く。

| 画面 | 修正前・指で2回 | 修正前・マウスから指 | 修正後・両方の操作 |
| --- | --- | --- | --- |
| 日本語、Chromium | ![2マスを塗っても枠がない](before-ja-touch.png) | ![枠が左に残っている](before-ja-mixed.png) | ![右に枠が移る](after-ja.png) |
| 英語、WebKit | ![Neither shaded cell is outlined](before-en-touch.png) | ![The outline stays on the left](before-en-mixed.png) | ![The cell on the right is outlined](after-en.png) |

## 操作手順

1. 新しいブラウザーコンテキストで `/master` を開く。「盤面」の「盤面スタイル」で選択カーソルの色を `#00717e`、太さを6にする。
2. 「問題」→「塗り」を開き、マスを対象にする。初期盤面の上から2行目、左から2番目と3番目を順に1回ずつタップする。
3. 同じ初期状態から、今度は左をマウスでクリックし、マウスを盤外に動かしてから右を指でタップする。マウスを動かすのは、ホバー表示を選択枠と区別するため。
4. どちらの操作でも撮影後に「数字」に切り替え、さらに右隣をタップする。数字の選択は修正前後ともタップ先に付く。

[修正前](https://github.com/logicpuzzle-app/puzzle-kit/commit/1ce07a7b4a6d9b3e02e8f3df35467b98919d2867) と [修正後](https://github.com/logicpuzzle-app/puzzle-kit/commit/4af27b7af428fc8031247d73b39768409ae6ee19) の配布用ビルドを使用。Playwright のタッチ入力を有効にし、日本語は Chromium の1180 × 790、英語は WebKit の390 × 844（デバイスピクセル比2）で確認した。実機での試験は行っていない。

フォントと画面内の画像の読み込みを待って撮影し、6枚を目視した。修正後の2通りの操作は言語ごとにPNGの内容が同じだったので各1枚とした。[測定結果](evidence.json) にブラウザーの版、操作位置、選択枠の範囲、画像のSHA-256を記録した。`selected` は左の塗り、右の塗り、数字の順。`current` は操作先に枠が1個、`missing` は枠なし、`elsewhere` は別のマスに枠があることを表す。

## 回帰テスト

- [入力テスト](../../../src/test/surfaceTapCursor.test.tsx) は修正前に20件中5件が失敗し、修正後に全件成功。ペン、色の変更と取り消し、分割したマス、旧形式の盤面、同じIDの頂点、接触中に盤面が変わる場合を含む。
- [ブラウザー試験](../../../e2e/tap-input.spec.ts) は、指、マウス、指の順に別のマスを塗り、操作ごとの枠と塗りの数を照合する。最後の塗りだけを取り消すところまで確認する。修正前の配布用ビルドではモバイル版のChromiumとWebKitで最初の枠が0個、修正後は各3回とも成功した。

```sh
npm run test:unit -- src/test/surfaceTapCursor.test.tsx
QA_INCLUDE_PRODUCTION_TESTS=1 npm run test:e2e -- --project=mobile-chrome --project=mobile-webkit e2e/tap-input.spec.ts
```
