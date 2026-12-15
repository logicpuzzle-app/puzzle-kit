# 書き出し時に余白を除いた部屋境界の位置を保つ

[Issue #148](https://github.com/logicpuzzle-app/puzzle-kit/issues/148) · Penpa 書き出しと再読み込み · Chrome 159.0.8154.59 · 1120 × 720

上に2行、左に1列の余白を持つ 2×3 の盤面で、上段の1マス目と2マス目の間に壁を置きます。Penpa 形式に書き出し、再度読み込みます。puzz.link は余白の有無で出力が一致することをテストします。

| 修正前 | 修正後 |
| --- | --- |
| 再読み込みで壁が失われます。 | 上段の1マス目と2マス目の間に壁が戻ります。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs board-export 5ba34e8447316873d3c1d8a25a5fa2549eb6b06d 3263de5d936958949a383edd637dd933fec27912` を実行します。
4. `npm run test:run -- src/test/externalBoardSlots.test.ts src/test/puzzlink-import.test.ts src/test/penpaImportUrl.test.ts` の24件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/board-export.mjs)
