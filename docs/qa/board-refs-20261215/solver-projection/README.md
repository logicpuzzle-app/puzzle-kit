# ソルバーの線を盤面の頂点と辺に合わせて表示する

[Issue #134](https://github.com/logicpuzzle-app/puzzle-kit/issues/134) · 編集画面のソルバーモード · Chrome 159.0.8154.59 · 1120 × 720

同じ ID を持つセル・頂点・辺がある 2×2 の盤面で、頂点を指定した上辺と、辺だけを指定した縦線を解答として表示します。描画された線分の両端を測ります。LITS の部屋境界とソルバーのデスクトップ・モバイル15件も、移行後のコードで通過しました。

| 修正前 | 修正後 |
| --- | --- |
| 数字から斜めに1本延び、縦線が欠けます。 | 左上の頂点から横に1本、そこから下に1本が表示されます。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs solver-projection 12cbe46e58ad64fa413f1ce2ec55f4444eecc727 376f4dd482b6d05dee1864b84666e8a5791631d3` を実行します。
4. `npm run test:run -- src/test/solverGridReferences.test.ts src/test/solverLayerIdentity.test.tsx src/test/workerBoard.test.ts` の8件と `npm run build:lib && npm run typecheck:e2e` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/solver-projection.mjs)
