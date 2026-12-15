# ナンプレの生成結果を読み込み先のセルと境界に対応させる

[Issue #141](https://github.com/logicpuzzle-app/puzzle-kit/issues/141) · 変換 API と編集画面 · Chrome 159.0.8154.59 · 1120 × 720

生成処理と盤面の変換を切り分けるため、NPGenerator の出力形式で 2×2 の変換用データを用意します。上段を「1、2」、右下を「1」として、変換 API の戻り値を編集画面に表示します。

| 修正前 | 修正後 |
| --- | --- |
| 右上に「1」だけが表示され、境界が消えます。 | 指定した位置に3個の数字とブロックの境界が表示されます。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs npgen-input fedf3e37c2de02d4ab6f6db2c404477e4e4ce308 a96e040f5a12bbc4bfeb1b77be0ea5f5d9ec8109` を実行します。
4. `npm run test:run -- src/test/npgenAdapter.test.ts` の10件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/npgen-input.mjs)
