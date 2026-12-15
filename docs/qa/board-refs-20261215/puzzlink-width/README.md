# puzz.link の数字を入力データの列数で折り返す

[Issue #146](https://github.com/logicpuzzle-app/puzzle-kit/issues/146) · puzz.link の読み込みと編集画面 · Chrome 159.0.8154.59 · 1120 × 720

`sudoku/4/4/12342` を読み込み、編集画面に表示された数字と5個目の位置を比較します。幅5の edit 形式も自動テストの対象です。

| 修正前 | 修正後 |
| --- | --- |
| 「1234」だけが表示されます。 | 2行目の先頭に5個目の「2」が入ります。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs puzzlink-width c9b2402cb45a611ea67e3619ccfb5a809902a8e8 128c03382138e27aab47300fbe9815d80ac14a49` を実行します。
4. `npm run test:run -- src/test/puzzlink-import.test.ts` の18件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/puzzlink-width.mjs)
