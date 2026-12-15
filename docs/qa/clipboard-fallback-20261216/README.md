# URLコピーの失敗を正しく表示し、再試行時に古い結果を消す の確認

[Issue #213](https://github.com/logicpuzzle-app/puzzle-kit/issues/213) · 2026-12-16 · Chrome（日本語、1190 × 740）

代替コピーが失敗を返したときも成功扱いになっていました。代替処理の結果を返し、選択やコピーが例外になっても一時入力欄を削除します。書き出しダイアログは再試行時に前回の通知を消し、別の操作や閉じた後の遅い応答を無視します。

| 変更前 · `54f90275` | 変更後 · `9bdf794c` |
| --- | --- |
| 2通りの操作がともに失敗しても「コピーしました」と表示。 | 「URLのコピーに失敗しました」と表示。再試行が成功すれば成功を表示。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. `/edit` でぬりかべに数字を置き、ファイルから puzz.link にエクスポートします。
2. Chrome 内で `writeText` の拒否と `execCommand` の false を模擬し、通知を記録します。
3. 通知を閉じて代替操作だけ成功するように切り替え、同じ操作で成功通知が出ることを確認します。

[操作スクリプト](check.mjs) · [変更前の記録](before.json) · [変更後の記録](after.json)

2つの比較元で依存関係を準備し、別々のポートで開発サーバーを起動します。確認用のスクリプトはこのディレクトリにあります。次のコマンドはリポジトリ直下から実行します。

```sh
PLAYWRIGHT_CHANNEL=chrome node docs/qa/clipboard-fallback-20261216/check.mjs 5052 before .work/qa-213
PLAYWRIGHT_CHANNEL=chrome node docs/qa/clipboard-fallback-20261216/check.mjs 5053 after .work/qa-213
npm run test:run -- src/test/clipboardFallback.test.tsx src/test/export.test.ts src/test/penpaCompat.test.ts src/test/penpaImportUrl.test.ts src/test/externalBoardSlots.test.ts
node_modules/.bin/eslint --max-warnings=0 src/components/dialogs/ImportExportDialog.tsx src/test/clipboardFallback.test.tsx src/utils/export.ts
npm run typecheck
node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/clipboardFallback.test.tsx
git diff --check
```

## 確認結果

修正前に新規7件中4件の失敗を確認。修正後は5ファイル35件、型検査、変更ファイルの ESLint が通過しました。Chrome で各操作を2回呼び、一時入力欄の残数は0件でした。

クリップボードの実データに触れないように書き込みの成否を模擬しました。ダイアログの応答は各コピー操作の有効期間内だけ採用し、盤面のIDや外部URLの生成方式には変更を加えていません。

[比較元、画面のパスと画像の SHA-256](evidence.json)
