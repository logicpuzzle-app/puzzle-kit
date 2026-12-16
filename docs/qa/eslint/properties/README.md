# 色・線・方向のパネルで現在の選択に応じて設定を反映する

[Issue #197](https://github.com/logicpuzzle-app/puzzle-kit/issues/197) · `feature/lint-properties`

色パレットを描画部品から分け、数字の色の変更にはその操作で解決した選択先を使います。線一覧では現在のストアと線のグループに合わせて処理を更新し、方向・スタイル・数字パネルの未使用の計算を除きました。

選択先は現在の盤面から解決し、参照できないマスには数字を適用しません。各レイヤーで選択している線の参照を使用します。保存・旧形式・履歴の形式は変えません。

## 静的検査の結果

変更した JavaScript・TypeScript ファイルを同じ ESLint で検査し、結果をブラウザで撮影しました。両方の版に存在するファイル、新規追加または分割したファイルをそれぞれの版で検査します。対象の指摘が統合前の一覧と、ファイル・行・列・ルール・重要度で一致することを確認しました。

| 修正前 · `5f2be37d` | 修正後 · `327c8b7e` |
| --- | --- |
| エラー14件、警告6件 | エラー0件、警告0件 |
| ![修正前](before.png) | ![修正後](after.png) |

## 確認した動作とテスト

- `npm run test:run -- src/test/numberPadHistory.test.tsx src/test/directional src/test/areaIdentity.test.tsx src/test/line src/test/multicolor src/test/numberSelectionIdentity.test.tsx src/test/numberEntries.test.ts src/test/ruleClues.test.tsx src/test/annotationSelection.test.tsx src/test/symbolSize.test.tsx src/test/specialSelectionExport.test.tsx` は155件通過しました。
- `npm run typecheck` と変更ファイルの `eslint --max-warnings=0` が通りました。
- `npm run build:lib` を確認しました。
- 数字と位置選択、線の一覧、多色、方向、注記、特殊ツールを検査しました。検証時に再現した色変更による数字の重複は #221、並べ替え後の範囲選択は #222 で別々に修正します。

## 画像を再取得する

リポジトリのルートで修正後の版を使用します。[共通の比較スクリプト](https://github.com/logicpuzzle-app/puzzle-kit/blob/63e6500367d60b628ace8743d6ec069a0147bac5/scripts/qa-eslint.mjs) は #187 で追加しました。

```sh
npm ci
npx playwright install chromium
mkdir -p .work
git show 63e6500367d60b628ace8743d6ec069a0147bac5:scripts/qa-eslint.mjs > .work/qa-eslint.mjs
node .work/qa-eslint.mjs 5f2be37daa55ef469d09b8cdaaf42b349fea4a09 327c8b7e48d83b51e610093010f482b300c787fd 197 .work/qa-197
```

[診断結果と各画像の SHA-256](evidence.json)
