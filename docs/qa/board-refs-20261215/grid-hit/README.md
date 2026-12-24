# 余白付き盤面で端の頂点まで入力できるようにする

[Issue #140](https://github.com/logicpuzzle-app/puzzle-kit/issues/140) · 編集画面でのマウス操作 · Chrome 159.0.8154.59 · 1120 × 720

左に2列、上に1行の余白を設けた 2×2 のマスで格子点の線ツールを選びます。マウスで右上角から1マス下へドラッグし、記録された線の両端を比較します。

| 修正前 | 修正後 |
| --- | --- |
| ドラッグしても線が追加されません。 | 右端に縦線が入り、一覧に1件表示されます。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs grid-hit fedf3e37c2de02d4ab6f6db2c404477e4e4ce308 1786c8d9255fcc964bc2d03b9f222f53b39999d9` を実行します。
4. `npm run test:run -- src/test/gridPointIdentity.test.tsx` の1件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/grid-hit.mjs)
