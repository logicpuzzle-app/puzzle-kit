# 塗りの制約を実際のセルと接続先に限定する

[Issue #150](https://github.com/logicpuzzle-app/puzzle-kit/issues/150) · 編集画面でのマウス操作 · Chrome 159.0.8154.59 · 1120 × 720

左上のセルと上辺の頂点に同じ ID を使います。上辺に線を引き、隣接制約を有効にしたまま左上のセルをマウスでクリックし、保存された塗りを数えます。

| 修正前 | 修正後 |
| --- | --- |
| 頂点の線に阻まれ、塗りが記録されません。 | セルが黒く塗られます。セル間の線がある場合は引き続き塗りを制限します。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs shading-scope 3302342d9bd85563722983bba0f0d479de69f866 499b89ddbade2ed52db51d81ec83ca91aacd19b4` を実行します。
4. `npm run test:run -- src/test/shadingScope.test.tsx` の4件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/shading-scope.mjs)
