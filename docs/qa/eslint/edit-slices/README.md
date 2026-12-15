# 盤面の編集・試行操作から未使用の値を除き履歴を保持する

[Issue #194](https://github.com/logicpuzzle-app/puzzle-kit/issues/194) · `feature/lint-edit-slices`

線の接続順と向きは線分の実データで決めます。範囲が延びた線は、元の1辺への参照を複製から外します。除外操作で以前の呼び出し方を保ち、部屋の消去では複製から部屋情報だけを外します。

線の記録キーと端点の参照種別を維持し、重なりは盤面から得た位置で調べます。曖昧な旧形式の入力からは種類を推定せず、除外中も同じ盤面の履歴を使用します。ファイル形式は変えません。

## 静的検査の結果

変更した JavaScript・TypeScript ファイルを同じ ESLint で検査し、結果をブラウザで撮影しました。両方の版に存在するファイル、新規追加または分割したファイルをそれぞれの版で検査します。対象の指摘が統合前の一覧と、ファイル・行・列・ルール・重要度で一致することを確認しました。

| 修正前 · `5f2be37d` | 修正後 · `ded32327` |
| --- | --- |
| エラー14件、警告0件 | エラー0件、警告0件 |
| ![修正前](before.png) | ![修正後](after.png) |

## 確認した動作とテスト

- `npm run test:run -- src/store/slices/elements/helpers/lines.test.ts src/test/line src/test/lits src/test/roomValidation.test.ts src/test/ruleRooms.test.ts src/test/puzzleSession.test.ts src/test/cellExclusion.test.ts src/test/legacyExcludedEditsIdentity.test.ts src/test/solverLayerIdentity.test.tsx src/test/directionalHistory.test.ts src/test/arrowHighlight.test.ts src/test/annotationSelection.test.tsx src/test/vertexSurfaces.test.ts` は173件通過しました。
- `npm run typecheck` と変更ファイルの `eslint --max-warnings=0` が通りました。
- 矢印の曲がり・逆向き・競合、線の延長、LITSの未確定判定、除外の連続操作と履歴、試行レイヤーを検査しました。線分テストでも位置と識別子を別々に与えています。

## 画像を再取得する

リポジトリのルートで修正後の版を使用します。[共通の比較スクリプト](https://github.com/logicpuzzle-app/puzzle-kit/blob/63e6500367d60b628ace8743d6ec069a0147bac5/scripts/qa-eslint.mjs) は #187 で追加しました。

```sh
npm ci
npx playwright install chromium
mkdir -p .work
git show 63e6500367d60b628ace8743d6ec069a0147bac5:scripts/qa-eslint.mjs > .work/qa-eslint.mjs
node .work/qa-eslint.mjs 5f2be37daa55ef469d09b8cdaaf42b349fea4a09 ded32327dbd1a11041cda5ab6c308785eef3e369 194 .work/qa-194
```

[診断結果と各画像の SHA-256](evidence.json)
