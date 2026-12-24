# セル移行時に注記の参照先を正確に引き継ぐ

[Issue #132](https://github.com/logicpuzzle-app/puzzle-kit/issues/132) · 移行 API と編集画面 · Chrome 159.0.8154.59 · 1120 × 720

2×2 の盤面で「1」の注記キーに削除するセルの ID と同じ文字を含め、「2」を右上に移し、「3」のセルを削除します。移行関数の戻り値を編集画面に読み込み、盤面の数字を照合します。

| 修正前 | 修正後 |
| --- | --- |
| 右下の「3」だけが残ります。 | 上段に「1」と「2」が並び、「3」が消えます。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs remap-cells f0c0286696974dd9408aa778b4bf5a7bb95a736b 91a87b4dd42e873932c4cd97ff314d748ef79ad6` を実行します。
4. `npm run test:run -- src/test/resizeReferences.test.ts` の4件と `npm run build:lib` が通ることを確認しました。

初回 CI で LITS とスリザーリンクの描画に影響が出たため、参照の解決方法を変更する部分を、描画側と同時に移行する #134 に分けました。分離後のローカル検証で LITS とソルバーのデスクトップ・モバイル計15件と、アプリのビルドが通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/remap-cells.mjs)
