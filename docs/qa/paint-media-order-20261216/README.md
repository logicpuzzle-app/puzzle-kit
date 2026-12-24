# Paintで選び直した背景を古い画像やPDFが上書きする問題を修正 の確認

[Issue #227](https://github.com/logicpuzzle-app/puzzle-kit/issues/227) · 2026-12-16 · Chrome（日本語、1190 × 740）

画像の選び直し、削除、ダイアログを閉じたとき、画面を離れたときに、先に開始した読み込みを失効させます。古い処理の完了やエラーで、新しい背景や進行表示を変更しません。

| 変更前 · `e4547060` | 変更後 · `6f17d801` |
| --- | --- |
| 青が一度表示されます。赤の読み込みが遅れて終わると盤面は赤に戻ります。 | 先に選んだ赤の読み込みが遅れて終わっても、盤面には最後に選んだ青が残ります。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. Paintで赤いSVGを選択します。このファイルの読み込み開始だけを遅らせます。
2. 青いSVGを選択し、背景が青になったことを確認します。
3. 赤の読み込みを再開し、両方が完了した後の背景をSVGの画像データと画面で照合します。

[操作スクリプト](check.mjs) · [変更前の記録](before.json) · [変更後の記録](after.json)

2つの比較元で依存関係を準備し、別々のポートで開発サーバーを起動します。確認用のスクリプトはこのディレクトリにあります。次のコマンドはリポジトリ直下から実行します。

```sh
PLAYWRIGHT_CHANNEL=chrome node docs/qa/paint-media-order-20261216/check.mjs 5052 before .work/qa-227
PLAYWRIGHT_CHANNEL=chrome node docs/qa/paint-media-order-20261216/check.mjs 5053 after .work/qa-227
npm run test:run -- src/test/{paintMedia,paintControls,backgroundImageLayer}.test.tsx
node_modules/.bin/eslint --max-warnings=0 src/hooks/paint/usePaintMedia.ts src/test/paintMedia.test.tsx
npm run typecheck
node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/paintMedia.test.tsx
git diff --check
QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5053 node_modules/.bin/playwright test e2e/pdf-import.spec.ts e2e/board-rotation.spec.ts -g "Paint"
```

## 確認結果

当初の回帰試験10件は修正前にすべて失敗しました。PDFの再試行と壊れたページの検査を加え、修正後は3ファイル17件が通過しました。実際のPDFワーカーを使うブラウザ試験と回転時の画像操作の計6件、変更ファイルの ESLint と型検査も通過しました。

対象はPaintの背景画像とPDFの選択処理です。PDF内のページ番号と選択中の一覧の添字を区別します。盤面の参照、保存形式、描画ツールや履歴形式は変えていません。

[比較元、画面のパスと画像の SHA-256](evidence.json)
