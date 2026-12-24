# 部屋内の個数と隣接を実際のマスで判定する

[Issue #160](https://github.com/logicpuzzle-app/puzzle-kit/issues/160) · 判定 API の検証用画面 · Chrome 159.0.8154.59 · 1056 × 454

2×2 の部屋に 2 を置き、上段の2マスを塗ります。へやわけの隣接違反、のりのりの孤立、部屋の数字の各条件を個別に評価します。比較元は #157 の照会関数を含む版です。

| 修正前 | 修正後 |
| --- | --- |
| 隣接を見逃し、孤立と個数の違反を誤って返します。 | 隣接した実際の2マスを返し、孤立も個数の違反もありません。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs room-validation 35d283520912c2691f78824b8f9fd9865ce1f7f7 0d265e0b77f9f4fe7b5c2eb39796a79ef8a673a0` を実行します。
4. `npm run test:run -- src/test/roomValidation.test.ts src/test/loopValidation.test.ts src/test/nurimisakiIdentity.test.ts src/test/litsValidation.test.ts src/test/litsHighlight.test.ts` の39件と `npm run typecheck && npm run build:lib` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/room-validation.mjs)
