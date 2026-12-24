# 旧形式のファイルを直前の盤面設定から独立して開く

[Issue #143](https://github.com/logicpuzzle-app/puzzle-kit/issues/143) · メニューの読み込み処理と編集画面 · Chrome 159.0.8154.59 · 1120 × 720

放射状の盤面を強度68%で適用してから、形状の指定がない旧形式の 4×6 ファイルをメニューの読み込み処理で開きます。格子の形と採用された参照モードを検査します。

| 修正前 | 修正後 |
| --- | --- |
| 前の放射状の変形が次の問題に残ります。 | 旧形式の既定値である正方形の格子になります。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs document-scope 3302342d9bd85563722983bba0f0d479de69f866 b6e82e00e3403e77bea2174ab4433ff17f34381b` を実行します。
4. `npm run test:run -- src/test/topologyPersistence.test.ts` の5件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/document-scope.mjs)
