# ダイアログの再表示と入力値のリセットを操作に合わせる

[Issue #199](https://github.com/logicpuzzle-app/puzzle-kit/issues/199) · `feature/lint-dialog-input`

文字・数字の入力欄をセルと初期値、盤面設定を編集中の盤面、URL入力を開いている期間に紐づけました。数値はフォーカスが外れたときに一度だけ確定し、Escapeで破棄します。数字以外の文字が混ざる値と有限でない値は受け付けません。

セルIDは編集中の対象の同一性だけに使います。盤面、参照モード、レイヤーが変わるか閉じたときに文字入力の処理を失効させます。同じセルを再度開いても以前の送信は受け付けません。

## 静的検査の結果

変更した JavaScript・TypeScript ファイルを同じ ESLint で検査し、結果をブラウザで撮影しました。両方の版に存在するファイル、新規追加または分割したファイルをそれぞれの版で検査します。対象の指摘が統合前の一覧と、ファイル・行・列・ルール・重要度で一致することを確認しました。

| 修正前 · `5f2be37d` | 修正後 · `ebc9e63b` |
| --- | --- |
| エラー8件、警告0件 | エラー0件、警告0件 |
| ![修正前](before.png) | ![修正後](after.png) |

### 編集画面の比較

Paint で画像を読み込み、盤面調整の行数を9から5に書き換えて Escape を押します。修正前は5行に変更され、修正後は元の9行を保ちます。

| 修正前 | 修正後 |
| --- | --- |
| ![変更前の操作](before-numeric.png) | ![変更後の操作](after-numeric.png) |

[変更前の記録](before-numeric.json) · [変更後の記録](after-numeric.json) · [操作スクリプト](numeric.mjs)

両版を別の作業ディレクトリで `npm run dev -- --host 127.0.0.1 --port 5050`（変更後は5051）で起動します。画像を含む版で `node docs/qa/eslint/dialog-input/numeric.mjs 5050 before .work/numeric` と `node docs/qa/eslint/dialog-input/numeric.mjs 5051 after .work/numeric` を実行します。

## 確認した動作とテスト

- `npm run test:run -- src/test/{dialogDrafts,textInputDialog,textSymbols,referenceMode}.test.tsx src/test/numberEntries.test.ts` は38件通過しました。
- `npm run typecheck` と変更ファイルの `eslint --max-warnings=0` が通りました。
- `node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/dialogDrafts.test.tsx` を確認しました。
- 新規8件中6件で修正前の失敗を再現しました。Enterの二重確定、Escapeによる誤確定、同じ初期値を持つ別セル、候補配列の再生成、古い文字ダイアログのコールバック、URLの再表示と盤面の差し替えを確認しました。

## 画像を再取得する

リポジトリのルートで修正後の版を使用します。[共通の比較スクリプト](https://github.com/logicpuzzle-app/puzzle-kit/blob/63e6500367d60b628ace8743d6ec069a0147bac5/scripts/qa-eslint.mjs) は #187 で追加しました。

```sh
npm ci
npx playwright install chromium
mkdir -p .work
git show 63e6500367d60b628ace8743d6ec069a0147bac5:scripts/qa-eslint.mjs > .work/qa-eslint.mjs
node .work/qa-eslint.mjs 5f2be37daa55ef469d09b8cdaaf42b349fea4a09 ebc9e63b07826abd55e4301c1ecb1268dc75f719 199 .work/qa-199
```

[診断結果と各画像の SHA-256](evidence.json)
