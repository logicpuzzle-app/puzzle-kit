# 区切り文字を含む端点でも2本の線を区別する

[Issue #142](https://github.com/logicpuzzle-app/puzzle-kit/issues/142) · 線の追加 API と編集画面 · Chrome 159.0.8154.59 · 1120 × 720

頂点の組を `f` と `d-e`、`e-f` と `d` にします。標準の addLine 操作で斜線と下辺を1本ずつ追加し、画面と保存される線の数を比較します。

| 修正前 | 修正後 |
| --- | --- |
| 斜線だけが残ります。 | 斜線と下辺の両方が残ります。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs line-records fedf3e37c2de02d4ab6f6db2c404477e4e4ce308 8bb4251a5542fc9380f8381a2a62524679a40461` を実行します。
4. `npm run test:run -- src/test/lineRecordScope.test.ts src/test/lineIdentity.test.tsx src/test/lineOverlap.test.ts` の23件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/line-records.mjs)
