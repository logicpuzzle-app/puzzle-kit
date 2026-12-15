# ペイントの調整・モード切替・数字パネルで現在の状態を使う

[Issue #200](https://github.com/logicpuzzle-app/puzzle-kit/issues/200) · `feature/lint-paint-controls`

カテゴリ、線の基準点、選択色を現在の入力モードとツール設定から求めます。カテゴリから入力モードを変えたときにも選んだ色を維持します。数字パネルと画像位置の初期化、メニューの言語切替を整理しました。

色の識別子は対応する色見本を探すためだけに使います。フリーハンドは格子に吸着せず、線ツールに戻ると既存の方向設定または直交に戻る仕様を維持しました。盤面の参照や履歴の形式は変更しません。

## 静的検査の結果

変更した JavaScript・TypeScript ファイルを同じ ESLint で検査し、結果をブラウザで撮影しました。両方の版に存在するファイル、新規追加または分割したファイルをそれぞれの版で検査します。対象の指摘が統合前の一覧と、ファイル・行・列・ルール・重要度で一致することを確認しました。

| 修正前 · `5f2be37d` | 修正後 · `b0e16c82` |
| --- | --- |
| エラー10件、警告4件 | エラー0件、警告0件 |
| ![修正前](before.png) | ![修正後](after.png) |

### 編集画面の比較

Paint で赤を選択し、数字ツールに切り替えます。変更前の選択表示とツールの色は緑、変更後は赤です。

| 修正前 | 修正後 |
| --- | --- |
| ![変更前の操作](before-paint.png) | ![変更後の操作](after-paint.png) |

[変更前の記録](before-paint.json) · [変更後の記録](after-paint.json) · [操作スクリプト](paint.mjs)

両版を別の作業ディレクトリで `npm run dev -- --host 127.0.0.1 --port 5050`（変更後は5051）で起動します。画像を含む版で `node docs/qa/eslint/paint-controls/paint.mjs 5050 before .work/paint` と `node docs/qa/eslint/paint-controls/paint.mjs 5051 after .work/paint` を実行します。

## 確認した動作とテスト

- `npm run test:run -- src/test/{paintControls,numberPadHistory,lineIdentity}.test.tsx src/test/{mouseDownStrategies,lineRecordScope}.test.ts` は44件通過しました。
- `npm run typecheck` と変更ファイルの `eslint --max-warnings=0` が通りました。
- `node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/paintControls.test.tsx` を確認しました。
- 追加テスト3件のうち変更前に失敗したのは赤を選んだ後のカテゴリ切替です。6カテゴリ・21モードと5色、かな入力、フリーハンド、セルと頂点、数字パネルの再表示を確認しました。開発サーバーで `QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5051 npx playwright test e2e/pdf-import.spec.ts e2e/board-rotation.spec.ts -g Paint` を実行し、Chromium と WebKit 計6件が通りました。非同期読み込みが逆転する場合は #227 に分けました。

## 画像を再取得する

リポジトリのルートで修正後の版を使用します。[共通の比較スクリプト](https://github.com/logicpuzzle-app/puzzle-kit/blob/63e6500367d60b628ace8743d6ec069a0147bac5/scripts/qa-eslint.mjs) は #187 で追加しました。

```sh
npm ci
npx playwright install chromium
mkdir -p .work
git show 63e6500367d60b628ace8743d6ec069a0147bac5:scripts/qa-eslint.mjs > .work/qa-eslint.mjs
node .work/qa-eslint.mjs 5f2be37daa55ef469d09b8cdaaf42b349fea4a09 b0e16c82f352d4fc80a780d9048a457f00d2431b 200 .work/qa-200
```

[診断結果と各画像の SHA-256](evidence.json)
