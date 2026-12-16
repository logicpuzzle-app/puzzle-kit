# ストアのフックとコンテキストを表示コンポーネントから分ける

[Issue #195](https://github.com/logicpuzzle-app/puzzle-kit/issues/195) · `feature/lint-store-context`

モーダルとパズルの各Providerを独立したコンポーネントに分けました。利用側のインポート先は保ち、ストア全体と選択した値の型を区別します。

エディタごとに渡されたストアを選択します。別の盤面に切り替えた際に以前の購読を残さず、ID・未解決参照・旧形式・履歴の扱いは維持します。

## 静的検査の結果

変更した JavaScript・TypeScript ファイルを同じ ESLint で検査し、結果をブラウザで撮影しました。両方の版に存在するファイル、新規追加または分割したファイルをそれぞれの版で検査します。対象の指摘が統合前の一覧と、ファイル・行・列・ルール・重要度で一致することを確認しました。

| 修正前 · `5f2be37d` | 修正後 · `95ce4320` |
| --- | --- |
| エラー4件、警告0件 | エラー0件、警告0件 |
| ![修正前](before.png) | ![修正後](after.png) |

## 確認した動作とテスト

- `npm run test:run -- src/test/storeProviders.test.tsx src/test/storeIsolation.test.ts src/test/storeIntegration.test.ts src/test/ruleSession.test.tsx src/test/puzzleSession.test.ts src/test/constraintPersistence.test.ts src/test/numberPadHistory.test.tsx` は42件通過しました。
- `npm run typecheck` と変更ファイルの `eslint --max-warnings=0` が通りました。
- `npm run build:lib` を確認しました。
- 入れ子のエディタで一方だけダイアログを開き、ストアを差し替えてから以前の盤面を変更しても別の画面に反映されないことを確認しました。Providerがない場合の既定ストアと公開用ビルドの型定義も確認しました。

## 画像を再取得する

リポジトリのルートで修正後の版を使用します。[共通の比較スクリプト](https://github.com/logicpuzzle-app/puzzle-kit/blob/63e6500367d60b628ace8743d6ec069a0147bac5/scripts/qa-eslint.mjs) は #187 で追加しました。

```sh
npm ci
npx playwright install chromium
mkdir -p .work
git show 63e6500367d60b628ace8743d6ec069a0147bac5:scripts/qa-eslint.mjs > .work/qa-eslint.mjs
node .work/qa-eslint.mjs 5f2be37daa55ef469d09b8cdaaf42b349fea4a09 95ce4320050002adcf9580d1b95eadcff9b1f93c 195 .work/qa-195
```

[診断結果と各画像の SHA-256](evidence.json)
