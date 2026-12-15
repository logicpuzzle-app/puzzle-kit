# 照明の範囲と判定を同じ盤面に合わせる

[Issue #158](https://github.com/logicpuzzle-app/puzzle-kit/issues/158) · 編集画面の解答レイヤーと判定 API · Chrome 159.0.8154.59 · 1220 × 790

ID の綴りが位置と対応しない 2×2 の盤面で、左上と右下にランプを置きます。編集画面の解答レイヤーに表示された黄色のマスを数え、未照明判定と照合します。さらに上段にランプを並べた場合の衝突判定を検査します。

| 修正前 | 修正後 |
| --- | --- |
| 2マスだけ点灯し、右上を未照明と判定します。上段に並べても衝突を見逃します。 | 4マスが点灯し、未照明は0マスです。上段に並べると2マスの衝突を検出します。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs akari-light 35d283520912c2691f78824b8f9fd9865ce1f7f7 69c30c5fda42ca1b65a6f16eabd97f18698288e9` を実行します。
4. `npm run test:run -- src/test/akariLight.test.ts src/test/loopValidation.test.ts` の9件と `npm run typecheck && npm run build:lib` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/akari-light.mjs)
