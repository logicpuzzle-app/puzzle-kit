# Penpa の点番号を生成時のセルと頂点に対応付ける

[Issue #147](https://github.com/logicpuzzle-app/puzzle-kit/issues/147) · Penpa 変換 API と編集画面 · Chrome 159.0.8154.59 · 1120 × 720

Penrose P3 の変換 API で元の点を高さ順に選び、上から5マスを青く塗ります。元の点と生成した盤面のセルをそれぞれ実座標で並べ、最初の5マスの対応を比較します。

| 修正前 | 修正後 |
| --- | --- |
| 5マスとも位置がずれ、青が中央や下側に現れます。 | 上部の5マスすべてが一致します。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs penpa-points 04a3ef70a72d93585f2ce8e7b613c95d0506b94c 02b0739178895e785be571eac2f7100d9d1b8874` を実行します。
4. `npm run test:run -- src/test/penpaImportUrl.test.ts` の4件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/penpa-points.mjs)
