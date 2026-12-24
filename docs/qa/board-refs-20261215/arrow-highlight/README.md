# 矢印の達成表示と判定で同じ黒マスを数える

[Issue #159](https://github.com/logicpuzzle-app/puzzle-kit/issues/159) · 編集画面の解答レイヤーと判定 API · Chrome 159.0.8154.59 · 1130 × 720

2×2 の左上に右向きの 1 を置き、その右を黒く塗ります。実際の編集画面で矢印の色を調べ、同じ入力で数字だけを 0 にした場合も達成表示と判定を照合します。

| 修正前 | 修正後 |
| --- | --- |
| 1 が黒のまま残ります。0 は達成と表示され誤りも検出されません。 | 1 は灰色に変わります。0 は達成にならず、左上が誤りとして返ります。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs arrow-highlight 35d283520912c2691f78824b8f9fd9865ce1f7f7 e31157b32bf80f925f1738c246e8f432173b96a7` を実行します。
4. `npm run test:run -- src/test/arrowHighlight.test.ts src/test/loopValidation.test.ts` の11件と `npm run typecheck && npm run build:lib` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/arrow-highlight.mjs)
