# ツールバーの選択とアイコンを更新できる状態に保つ

[Issue #196](https://github.com/logicpuzzle-app/puzzle-kit/issues/196) · `feature/lint-menu-tools`

リボン、動物、文字のアイコンを描画する部品と対応表を分離しました。従来のインポート先と別名を維持し、「終了」ではブラウザの移動APIを使います。

盤面・保存データの形式、参照の寿命、旧形式の解決方法、履歴は変更していません。

## 静的検査の結果

変更した JavaScript・TypeScript ファイルを同じ ESLint で検査し、結果をブラウザで撮影しました。両方の版に存在するファイル、新規追加または分割したファイルをそれぞれの版で検査します。対象の指摘が統合前の一覧と、ファイル・行・列・ルール・重要度で一致することを確認しました。

| 修正前 · `5f2be37d` | 修正後 · `363743aa` |
| --- | --- |
| エラー17件、警告0件 | エラー0件、警告0件 |
| ![修正前](before.png) | ![修正後](after.png) |

### 編集画面の比較

Chromeで同じ大きさの編集画面を開き、ファイルメニューと終了時の移動先を比較しました。3組撮影し、初回の組を掲載しています。2組でツールバーの画像アイコンの端（x=353、y=49）の1ピクセルの濃さに差があり、1組はPNGが完全に一致しました。同じ変更前の版でも両方の濃さが再現しました。

| 修正前 | 修正後 |
| --- | --- |
| ![変更前の操作](before-menu.png) | ![変更後の操作](after-menu.png) |

[変更前の記録](before-menu.json) · [変更後の記録](after-menu.json) · [操作スクリプト](menu.mjs)

両版を別の作業ディレクトリで `npm run dev -- --host 127.0.0.1 --port 5050`（変更後は5051）で起動します。画像を含む版で `node docs/qa/eslint/menu-tools/menu.mjs 5050 before .work/menu` と `node docs/qa/eslint/menu-tools/menu.mjs 5051 after .work/menu` を実行します。

## 確認した動作とテスト

- `npm run test:run -- src/test/toolbarMaps.test.tsx src/test/textSymbols.test.tsx src/test/symbolSize.test.tsx src/test/multicolorRibbon.test.tsx src/test/puzzleGenres.test.ts src/test/storeIntegration.test.ts src/test/ruleClues.test.tsx` は36件通過しました。
- `npm run typecheck` と変更ファイルの `eslint --max-warnings=0` が通りました。
- `npm run build:lib` を確認しました。
- 各対応表の計113項目を描画し、二重線、数字入力、矢印などの対応を検査しました。両版でファイルメニューを開き「終了」からトップに移動できることも確認しました。

## 画像を再取得する

リポジトリのルートで修正後の版を使用します。[共通の比較スクリプト](https://github.com/logicpuzzle-app/puzzle-kit/blob/63e6500367d60b628ace8743d6ec069a0147bac5/scripts/qa-eslint.mjs) は #187 で追加しました。

```sh
npm ci
npx playwright install chromium
mkdir -p .work
git show 63e6500367d60b628ace8743d6ec069a0147bac5:scripts/qa-eslint.mjs > .work/qa-eslint.mjs
node .work/qa-eslint.mjs 5f2be37daa55ef469d09b8cdaaf42b349fea4a09 363743aa4c12d33fa0a3b27d946c4555e17792f2 196 .work/qa-196
```

[診断結果と各画像の SHA-256](evidence.json)
