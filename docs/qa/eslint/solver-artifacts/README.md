# ソルバーの別名の重複定義と生成物の不要な無効化指定を解消する

[Issue #187](https://github.com/logicpuzzle-app/puzzle-kit/issues/187) · `feature/lint-solver-artifacts`

Simple Loop の WALL を EMPTY の値と型の別名として公開します。Taj Mahal の未使用の非公開引数を除き、埋め込みの TypeScript からソルバーを再生成しました。数独生成用の宣言から一括の無効化指定を除き、生成コマンドでも同じ処理を行います。

盤面・保存データの形式、参照の寿命、旧形式の解決方法、履歴は変更していません。

## 静的検査の結果

変更した JavaScript・TypeScript ファイルを同じ ESLint で検査し、結果をブラウザで撮影しました。両方の版に存在するファイル、新規追加または分割したファイルをそれぞれの版で検査します。対象の指摘が統合前の一覧と、ファイル・行・列・ルール・重要度で一致することを確認しました。

| 修正前 · `5f2be37d` | 修正後 · `63e65003` |
| --- | --- |
| エラー2件、警告2件 | エラー0件、警告0件 |
| ![修正前](before.png) | ![修正後](after.png) |

## 確認した動作とテスト

- `npm run check:solver-sourcemaps` は221個の埋め込みソースから442個の配布物と442個のマップを再現しました。
- `npm run test:run -- src/test/solverBundle.test.ts src/test/solverWorker.test.ts src/test/npgenAdapter.test.ts` は16件通過しました。Taj Mahal の同じ４つのヒントから得た10候補の組100通りは、変更前後で交差・重複の判定が一致しました。
- `npm run typecheck` に加えて、`tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --noEmit --skipLibCheck src/test/solverBundle.test.ts` で旧名と新名の型が互換であることを確認しました。数独の Wasm 本体は変更していません。

## 画像を再取得する

リポジトリのルートで修正後の版を使用します。[共通の比較スクリプト](https://github.com/logicpuzzle-app/puzzle-kit/blob/63e6500367d60b628ace8743d6ec069a0147bac5/scripts/qa-eslint.mjs) は #187 で追加しました。

```sh
npm ci
npx playwright install chromium
mkdir -p .work
git show 63e6500367d60b628ace8743d6ec069a0147bac5:scripts/qa-eslint.mjs > .work/qa-eslint.mjs
node .work/qa-eslint.mjs 5f2be37daa55ef469d09b8cdaaf42b349fea4a09 63e6500367d60b628ace8743d6ec069a0147bac5 187 .work/qa-187
```

[診断結果と各画像の SHA-256](evidence.json)
