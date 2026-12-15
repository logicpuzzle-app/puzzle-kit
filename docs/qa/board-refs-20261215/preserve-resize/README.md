# 移せない注記があるときに元の盤面と履歴を保持する

[Issue #133](https://github.com/logicpuzzle-app/puzzle-kit/issues/133) · 編集画面 · Chrome 159.0.8154.59 · 1120 × 720

左上に「0」がある 2×2 の正方形盤面を開き、編集画面の resizeGrid で六角形の 3×2 への変更を要求します。画面の警告・格子の種類・行数を検査します。

| 修正前 | 修正後 |
| --- | --- |
| 六角形に切り替わり「0」が見えなくなります。 | 正方形のまま「0」を保持し、変更できない理由を表示します。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs preserve-resize 09d8b56cac04477efb3183945457da829bb9d0bd 9f6fc14bd02e7e104e32a10f25d643edd17613f5` を実行します。
4. `npm run test:run -- src/test/resizeReferences.test.ts` の5件と `npm run build:lib` が通りました。取り消しとやり直し、空の盤面の変更も確認しました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/preserve-resize.mjs)
