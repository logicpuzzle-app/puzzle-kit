# 途中のセルが見つからない経路をつなげずに扱う

[Issue #137](https://github.com/logicpuzzle-app/puzzle-kit/issues/137) · 編集画面 · Chrome 159.0.8154.59 · 1120 × 720

上段には途中のセルを失った温度計、下段には両端が有効な温度計を設定します。描画された SVG の経路を取得し、下段の向きと両端を照合します。

| 修正前 | 修正後 |
| --- | --- |
| 上段も欠けた点を飛ばしてつながります。 | 正常な下段だけが元の位置に残ります。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs cell-paths 557cf92114d5c866a7bf7a5b00fe288e464f7da9 fe69f0d3818560f520638922eb5a95bf2e989316` を実行します。
4. `npm run test:run -- src/test/specialLayerIdentity.test.tsx` の3件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/cell-paths.mjs)
