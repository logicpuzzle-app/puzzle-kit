# ソルバーの解を余白の内側の正しい辺に戻す

[Issue #149](https://github.com/logicpuzzle-app/puzzle-kit/issues/149) · 内蔵ソルバーと編集画面 · Chrome 159.0.8154.59 · 1120 × 720

左に2列、上に1行の余白を取り、すべてのヒントが「2」の 2×2 スリザーリンクを内蔵ソルバーで解きます。解の8辺と、青い線の最小・最大座標を測ります。

| 修正前 | 修正後 |
| --- | --- |
| 余白にずれた位置でループが閉じます。 | 4個のヒントの周囲でループが閉じます。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs worker-slots 37860bba4d6c26c257ba486262b44683975c81bc 4d8ba7b2cad0e93736479920bc8c505276e8f2bc` を実行します。
4. `npm run test:run -- src/test/externalBoardSlots.test.ts src/test/workerBoard.test.ts` の5件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/worker-slots.mjs)
