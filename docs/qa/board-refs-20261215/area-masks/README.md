# 解答範囲の外側を実際のセルの形に沿ってマスクする

[Issue #138](https://github.com/logicpuzzle-app/puzzle-kit/issues/138) · 編集画面 · Chrome 159.0.8154.59 · 1120 × 720

2×2 の右上だけを解答可能な範囲にします。境界線が4辺あることと、その外の3マスに掛かる灰色のマスクの数を比較します。

| 修正前 | 修正後 |
| --- | --- |
| 青い枠だけが表示され、外側も白いままです。 | 枠を残したまま、外側の3マスが灰色になります。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs area-masks fedf3e37c2de02d4ab6f6db2c404477e4e4ce308 aacf8ca354c2f5de37b8fdcfecddebfa27cf74fc` を実行します。
4. `npm run test:run -- src/test/areaIdentity.test.tsx` の2件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/area-masks.mjs)
