# 黒と白の塊を実際の隣接から調べる

[Issue #161](https://github.com/logicpuzzle-app/puzzle-kit/issues/161) · 判定 API の検証用画面 · Chrome 159.0.8154.59 · 1056 × 454

2×2 の左上に 3 を置き、右下を除く3マスを黒くします。黒い L 字形・白い1マス・黒マスの数字の各判定で、違反箇所として返るセルを照合します。

| 修正前 | 修正後 |
| --- | --- |
| どの条件にも違反していないという結果になります。 | 黒の3マスと白の1マスがそれぞれ形の違反になります。3の数字に違反は出ません。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs block-validation 35d283520912c2691f78824b8f9fd9865ce1f7f7 470195d21f1273bb2027b8d939890fdb81d0f904` を実行します。
4. `npm run test:run -- src/test/blockValidation.test.ts src/test/loopValidation.test.ts` の8件と `npm run typecheck && npm run build:lib` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/block-validation.mjs)
