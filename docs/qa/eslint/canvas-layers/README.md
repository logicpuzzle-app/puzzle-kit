# 盤面レイヤーの描画に必要な依存関係と参照を揃える

[Issue #190](https://github.com/logicpuzzle-app/puzzle-kit/issues/190) · `feature/lint-canvas-layers`

盤面の外側にある辺の判定には、その描画で使う Topology を明示して渡します。ハイライトとボックス線の空配列・空オブジェクトは表示の計算内で扱い、呼び出されていないケージの境界計算と未使用の描画値を除きます。

隣接・外枠は描画する盤面の辺とセルのメタデータで判定します。解決できない境界や欠けた頂点の扱いは変更しません。保存形式、旧形式の変換と履歴は従来どおりです。

## 静的検査の結果

変更した JavaScript・TypeScript ファイルを同じ ESLint で検査し、結果をブラウザで撮影しました。両方の版に存在するファイル、新規追加または分割したファイルをそれぞれの版で検査します。対象の指摘が統合前の一覧と、ファイル・行・列・ルール・重要度で一致することを確認しました。

| 修正前 · `5f2be37d` | 修正後 · `eb042123` |
| --- | --- |
| エラー16件、警告5件 | エラー0件、警告0件 |
| ![修正前](before.png) | ![修正後](after.png) |

## 確認した動作とテスト

- `npm run test:run -- src/test/arrowHighlight.test.ts src/test/lineRender.test.ts src/test/gridPointIdentity.test.tsx src/test/specialLayerIdentity.test.tsx src/test/solverLayerIdentity.test.tsx src/test/hexGridUtils.test.ts src/test/multicolorLayerRender.test.tsx` は45件通過しました。
- `npm run typecheck` と変更ファイルの `eslint --max-warnings=0` が通りました。
- 線と端点、矢印、特殊記号、試行と解析結果、六角形と多色の描画を照合しました。

## 画像を再取得する

リポジトリのルートで修正後の版を使用します。[共通の比較スクリプト](https://github.com/logicpuzzle-app/puzzle-kit/blob/63e6500367d60b628ace8743d6ec069a0147bac5/scripts/qa-eslint.mjs) は #187 で追加しました。

```sh
npm ci
npx playwright install chromium
mkdir -p .work
git show 63e6500367d60b628ace8743d6ec069a0147bac5:scripts/qa-eslint.mjs > .work/qa-eslint.mjs
node .work/qa-eslint.mjs 5f2be37daa55ef469d09b8cdaaf42b349fea4a09 eb042123281979638a80a6601c3d97d63a1c97c9 190 .work/qa-190
```

[診断結果と各画像の SHA-256](evidence.json)
