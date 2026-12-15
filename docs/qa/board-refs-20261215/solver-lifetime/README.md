# 問題を切り替えたら前の解析結果と進行中の要求を破棄する

[Issue #144](https://github.com/logicpuzzle-app/puzzle-kit/issues/144) · 編集画面の問題切り替え · Chrome 159.0.8154.59 · 1120 × 720

左上が「0」の問題でソルバーの結果を表示し、青い線が描画されたことを確認します。次に、同じ寸法で左上が「1」の別の問題を読み込みます。

| 修正前 | 修正後 |
| --- | --- |
| 新しい「1」の上に前の解答線が残り、ソルバーモードが続きます。 | 線と結果表示が消え、新しい問題の編集に戻ります。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs solver-lifetime 3302342d9bd85563722983bba0f0d479de69f866 0017d1b16793bd0584d68b1c0ccc92d51041277d` を実行します。
4. `npm run test:run -- src/test/workerBoard.test.ts src/test/solverLayerIdentity.test.tsx` の9件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/solver-lifetime.mjs)
