# 試行時に二重線と壁を正しい端点に描く

[Issue #135](https://github.com/logicpuzzle-app/puzzle-kit/issues/135) · 編集画面の仮置き · Chrome 159.0.8154.59 · 1120 × 720

上辺を二重線にし、中央の縦の辺を壁にした解答を試行履歴に入れます。試行レイヤーに表示された線分と縦線の数を検査します。

| 修正前 | 修正後 |
| --- | --- |
| 上辺が1本になり、縦の壁が消えます。 | 上辺の二重線と縦の壁がそろって表示されます。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs trial-projection 3302342d9bd85563722983bba0f0d479de69f866 465a4fd994d9157cd8f5ba8691417f3f6a680d9a` を実行します。
4. `npm run test:run -- src/test/solverLayerIdentity.test.tsx` の7件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/trial-projection.mjs)
