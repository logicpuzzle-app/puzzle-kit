# セルの実際の境界に沿ってケージを描く

[Issue #136](https://github.com/logicpuzzle-app/puzzle-kit/issues/136) · 編集画面 · Chrome 159.0.8154.59 · 1120 × 720

座標が ID に含まれない左列の2セルに青い破線のケージを設定します。外周の線分を数え、共有する辺が内側に表示されないことを確認します。

| 修正前 | 修正後 |
| --- | --- |
| 枠が1辺も表示されません。 | 外周の6辺と左上のラベルが表示されます。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs cage-projection fedf3e37c2de02d4ab6f6db2c404477e4e4ce308 922939a463cc2de12e56edcc01d3611bf9fd208b` を実行します。
4. `npm run test:run -- src/test/specialLayerIdentity.test.tsx` の3件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/cage-projection.mjs)
