# 線の一覧で頂点とセルの座標を区別する

[Issue #139](https://github.com/logicpuzzle-app/puzzle-kit/issues/139) · 編集画面のプロパティ · Chrome 159.0.8154.59 · 1120 × 720

同じ ID を持つセルと頂点がある盤面で、左上の頂点から右隣の頂点へ線を1本置き、標準の線ツールで一覧を開きます。盤面と一覧の両方を撮影します。

| 修正前 | 修正後 |
| --- | --- |
| `(1,1)→(1,2)` とセルの記法になります。 | `+(1,1)→+(1,2)` と両端が頂点の記法になります。 |
| ![修正前](before.png) | ![修正後](after.png) |
| ![修正前の表示](before-detail.png) | ![修正後の表示](after-detail.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs line-list bc94015b50df383181d7f9a8c18a0d8e40ef2598 773542b88f46053e9706499ae81f525f8be07518` を実行します。
4. `npm run test:run -- src/test/areaIdentity.test.tsx` の3件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/line-list.mjs)
