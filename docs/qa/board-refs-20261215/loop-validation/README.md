# 白丸と黒丸の曲がり方を盤面上の線で判定する

[Issue #157](https://github.com/logicpuzzle-app/puzzle-kit/issues/157) · 判定 API の検証用画面 · Chrome 159.0.8154.59 · 1056 × 454

2×2 の外周を通る1つのループを作り、左上のマスに白丸または黒丸を置きます。判定 API が返した違反マスと、線が1つに連結するかを検査します。

| 修正前 | 修正後 |
| --- | --- |
| 白丸を曲がっても、黒丸の隣で曲がっても違反が出ません。 | 両方で左上の実際のマスを返し、輪の数は正常と判定します。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs loop-validation 950881e77d3ea81fa16e84f634aa2512bc8d2a21 f08108cb08b997b39d9475ad1b4a386781bbf766` を実行します。
4. `npm run test:run` の757件と `npm run typecheck && npm run build:lib` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/loop-validation.mjs)
