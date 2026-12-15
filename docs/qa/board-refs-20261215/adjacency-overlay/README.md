# 隣接表示で区切り文字を含むセルの組を区別する

[Issue #154](https://github.com/logicpuzzle-app/puzzle-kit/issues/154) · 編集画面 · Chrome 159.0.8154.59 · 1120 × 720

2×2 で上段を `d-e` と `f`、下段を `d` と `e-f` にして隣接セル表示を有効にします。上下左右に接する4組を線分の座標で照合します。

| 修正前 | 修正後 |
| --- | --- |
| 下の横線だけが消え、点線が3本になります。 | 4本の点線が表示されます。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs adjacency-overlay fedf3e37c2de02d4ab6f6db2c404477e4e4ce308 70e3229dd6840a91b879bac46a806d0caf769b41` を実行します。
4. `npm run test:run -- src/test/adjacencyOverlay.test.tsx` の1件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/adjacency-overlay.mjs)
