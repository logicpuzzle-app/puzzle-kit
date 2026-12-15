# 問題・解答レイヤーの表示設定を編集画面の再読み込み後も保持する の確認

[Issue #216](https://github.com/logicpuzzle-app/puzzle-kit/issues/216) · 2026-12-16 · Chrome（日本語、1190 × 740）

エディタで明示的に保存された表示設定を初期化時に読み込みます。購読開始時に既定値で上書きせず、変更したレイヤーの設定だけを保存します。自動保存した問題を先に復元した場合も表示設定を一緒に反映します。

| 変更前 · `095ccc92` | 変更後 · `b62c8288` |
| --- | --- |
| 再読み込みで「解答レイヤーを表示」に再びチェックが付き、7が表示されます。 | 解答は非表示のままで問題の3だけが見えます。チェックを入れると7が再表示されます。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. `/master` の問題に3、解答に7を置きます。
2. 「表示」メニューの「解答レイヤーを表示」を解除して自動保存を待ちます。
3. ページを再読み込みし、保存値・メニューのチェック・数字の件数と表示を検査します。もう一度解答を表示し、7が残っていることを確認します。

[操作スクリプト](check.mjs) · [変更前の記録](before.json) · [変更後の記録](after.json)

2つの比較元で依存関係を準備し、別々のポートで開発サーバーを起動します。確認用のスクリプトはこのディレクトリにあります。次のコマンドはリポジトリ直下から実行します。

```sh
PLAYWRIGHT_CHANNEL=chrome node docs/qa/restore-layer-visibility-20261216/check.mjs 5052 before .work/qa-216
PLAYWRIGHT_CHANNEL=chrome node docs/qa/restore-layer-visibility-20261216/check.mjs 5053 after .work/qa-216
npm run test:run -- src/test/layerVisibilityPreferences.test.tsx src/test/constraintPersistence.test.ts src/test/persistenceStatus.test.tsx src/test/storage.test.ts src/test/ruleSession.test.tsx src/test/legacyExcludedEditsIdentity.test.ts src/test/legacySplitIdentity.test.ts src/test/puzzleSession.test.ts
node_modules/.bin/eslint --max-warnings=0 src/PaintApp.tsx src/PlayerApp.tsx src/components/LocalPuzzleSession.tsx src/components/toolbar/menu/importHandlers.ts src/hooks/useInitialPuzzleLoad.ts src/hooks/useStoragePersistence.ts src/test/layerVisibilityPreferences.test.tsx src/utils/storage.ts
npm run typecheck
node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/layerVisibilityPreferences.test.tsx
git diff --check
QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5053 node_modules/.bin/playwright test e2e/puzzle-session.spec.ts
```

## 確認結果

修正前に9件が失敗しました。自動保存から戻る場合の失敗もChromeで再現し、追加テストを作りました。修正後は8ファイル64件、ファイルの読込・履歴に関するブラウザ試験12件、型検査、変更ファイルの ESLint が通過しました。

初期値の書き込みを省いた結果、従来の容量試験では新規キーの長さより小さい空きが残り、Chromeでは9文字の空きに7文字増えた問題が正常に保存されました。既存の試験用キーを1文字ずつ伸ばして実際に容量に達するまで埋めると、警告、直前の保存内容の保持、ファイル書き出し、再試行、再読み込みを確認できました。ChromiumとWebKitの通常・モバイルの4構成で各2回、計8件通過しました。

```sh
QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5053 node_modules/.bin/playwright test e2e/autosave-quota.spec.ts --repeat-each=2
```

問題と解答のデータは各1件のままです。表示の切り替えを履歴に入れず、盤面のIDにも変更を加えません。StrictModeでの再購読、共有URL、外部文書、他のUI設定の維持も検査しました。

[比較元、画面のパスと画像の SHA-256](evidence.json)
