# 盤面上に実在する辺だけで頂点の隣接を判定する

[Issue #152](https://github.com/logicpuzzle-app/puzzle-kit/issues/152) · API 検証用画面 · Chrome 159.0.8154.59 · 1080 × 448

2×2 の盤面を読み込み、実在する上辺と、不明な頂点・座標形式の未登録頂点・盤面指定なしの3条件で関数を呼び出します。通常画面からの利用は確認できていないため、API の戻り値を表で撮影しました。

| 修正前 | 修正後 |
| --- | --- |
| 4条件すべてで true を返します。 | 実在する上辺だけで true を返します。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs vertex-adjacency fedf3e37c2de02d4ab6f6db2c404477e4e4ce308 71beddc4a73dc489993b3f178ca67e7c67afa6b3` を実行します。
4. `npm run test:run -- src/test/lineUtils.test.ts` の25件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/vertex-adjacency.mjs)
