# ソルバーのワーカーで使われなくなった途中状態と識別子を整理する

[Issue #188](https://github.com/logicpuzzle-app/puzzle-kit/issues/188) · `feature/lint-worker-state`

5種類の解答変換で参照されていなかった途中解フラグを取り除きます。ぬりかべの転置指定を残し、２つのワーカーで一括キャンセルするときには待機中の処理を直接たどります。

解の参照は要求した盤面だけで有効です。変換表、不明な対象の扱い、保存形式と履歴の仕様を維持し、途中結果でも確定済みの要素だけを変換します。

## 静的検査の結果

変更した JavaScript・TypeScript ファイルを同じ ESLint で検査し、結果をブラウザで撮影しました。両方の版に存在するファイル、新規追加または分割したファイルをそれぞれの版で検査します。対象の指摘が統合前の一覧と、ファイル・行・列・ルール・重要度で一致することを確認しました。

| 修正前 · `5f2be37d` | 修正後 · `fe029de4` |
| --- | --- |
| エラー7件、警告0件 | エラー0件、警告0件 |
| ![修正前](before.png) | ![修正後](after.png) |

## 確認した動作とテスト

- `npm run test:run -- src/test/workerCancellation.test.ts src/test/cspuzWorker.test.ts src/test/solverWorker.test.ts src/test/workerBoard.test.ts src/test/solverGridReferences.test.ts` は14件通過しました。
- `npm run typecheck` と変更ファイルの `eslint --max-warnings=0` が通りました。
- 両方のワーカーで同時に２件を要求し、どちらも取り消されて次の要求が新しいワーカーで処理されることを検証しました。確定部分を返す処理、部屋の境界と余白付き盤面も確認しました。

## 画像を再取得する

リポジトリのルートで修正後の版を使用します。[共通の比較スクリプト](https://github.com/logicpuzzle-app/puzzle-kit/blob/63e6500367d60b628ace8743d6ec069a0147bac5/scripts/qa-eslint.mjs) は #187 で追加しました。

```sh
npm ci
npx playwright install chromium
mkdir -p .work
git show 63e6500367d60b628ace8743d6ec069a0147bac5:scripts/qa-eslint.mjs > .work/qa-eslint.mjs
node .work/qa-eslint.mjs 5f2be37daa55ef469d09b8cdaaf42b349fea4a09 fe029de472a1ee32324b83d3fb9fe22979b19ac7 188 .work/qa-188
```

[診断結果と各画像の SHA-256](evidence.json)
