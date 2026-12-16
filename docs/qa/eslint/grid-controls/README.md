# 盤面設定と記号サイズの編集値を、入力中の状態を保って同期する

[Issue #198](https://github.com/logicpuzzle-app/puzzle-kit/issues/198) · `feature/lint-grid-controls`

盤面形状、回転角、記号サイズの入力途中の値を対象の文書と設定値ごとに管理します。読み込み中の画像は、後から別の画像を選んだ場合や文書が変わった場合には適用しません。

新規作成・読み込みの成功時にだけ文書の識別用オブジェクトを入れ替えます。盤面や記号のIDを変更せず、識別用オブジェクトを保存ファイルや取り消し履歴に含めません。不明な対象の解決方法と旧形式の読み込みは維持します。

## 静的検査の結果

変更した JavaScript・TypeScript ファイルを同じ ESLint で検査し、結果をブラウザで撮影しました。両方の版に存在するファイル、新規追加または分割したファイルをそれぞれの版で検査します。対象の指摘が統合前の一覧と、ファイル・行・列・ルール・重要度で一致することを確認しました。

| 修正前 · `5f2be37d` | 修正後 · `5abdb283` |
| --- | --- |
| エラー9件、警告1件 | エラー0件、警告0件 |
| ![修正前](before.png) | ![修正後](after.png) |

### 編集画面の比較

9行の盤面を開き、行数の欄に5と入力して未確定のまま、保存しておいた同じ盤面を読み込みます。変更前は実際の盤面が9行でも入力欄に5が残ります。変更後は表示も9に戻ります。

| 修正前 | 修正後 |
| --- | --- |
| ![変更前の操作](before-drafts.png) | ![変更後の操作](after-drafts.png) |

[変更前の記録](before-drafts.json) · [変更後の記録](after-drafts.json) · [操作スクリプト](drafts.mjs)

両版を別の作業ディレクトリで `npm run dev -- --host 127.0.0.1 --port 5050`（変更後は5051）で起動します。画像を含む版で `node docs/qa/eslint/grid-controls/drafts.mjs 5050 before .work/drafts` と `node docs/qa/eslint/grid-controls/drafts.mjs 5051 after .work/drafts` を実行します。

## 確認した動作とテスト

- `npm run test:run -- src/test/gridControlDrafts.test.tsx src/test/boardRotation.test.ts src/test/symbolSize.test.tsx src/test/puzzleSession.test.ts src/test/boardExtentIdentity.test.ts src/test/isometric src/test/legacySplitIdentity.test.ts src/test/resizeReferences.test.ts src/test/constraintPersistence.test.ts src/test/storeIsolation.test.ts src/test/referenceMode.test.tsx` は64件通過しました。
- `npm run typecheck` と変更ファイルの `eslint --max-warnings=0` が通りました。
- `npm run build:lib && node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/gridControlDrafts.test.tsx` を確認しました。
- 新規4ケースは修正前に全件失敗し、修正後は全件通過しました。同じ大きさの文書の再読み込み、入力のキャンセル、回転の取り消し、記号の選択、遅れた画像読み込みを確認しました。表示番号の付け方は #224 に分けました。

## 画像を再取得する

リポジトリのルートで修正後の版を使用します。[共通の比較スクリプト](https://github.com/logicpuzzle-app/puzzle-kit/blob/63e6500367d60b628ace8743d6ec069a0147bac5/scripts/qa-eslint.mjs) は #187 で追加しました。

```sh
npm ci
npx playwright install chromium
mkdir -p .work
git show 63e6500367d60b628ace8743d6ec069a0147bac5:scripts/qa-eslint.mjs > .work/qa-eslint.mjs
node .work/qa-eslint.mjs 5f2be37daa55ef469d09b8cdaaf42b349fea4a09 5abdb283b014d0eee5c41fc32604e675c1ab9b3f 198 .work/qa-198
```

[診断結果と各画像の SHA-256](evidence.json)
