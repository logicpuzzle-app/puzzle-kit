# 同じ行列に複数の要素があるときは対象を一意に決めない

[Issue #151](https://github.com/logicpuzzle-app/puzzle-kit/issues/151) · セル検索 API の検証用盤面 · Chrome 159.0.8154.59 · 1120 × 720

検証用に左のマスを三角形2つに分け、右には正方形を置きます。両方のマスで findCellByIndex を呼び、実際に取得できたセルだけを青く塗って編集画面に表示します。

| 修正前 | 修正後 |
| --- | --- |
| 左の三角形の一方が勝手に選ばれます。 | 対象が1つに決まる右のマスだけが選ばれます。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs ambiguous-queries fedf3e37c2de02d4ab6f6db2c404477e4e4ce308 18293cf8ff55f237693dfc4d742cf7a4e5aa41d0` を実行します。
4. `npm run test:run -- src/test/boardQueries.test.ts src/test/topologyPersistence.test.ts` の5件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/ambiguous-queries.mjs)
