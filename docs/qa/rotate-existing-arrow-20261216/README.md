# 既存の矢印をドラッグしたとき、記号を残して向きを更新する の確認

[Issue #232](https://github.com/logicpuzzle-app/puzzle-kit/issues/232) · 2026-12-16 · Chrome（日本語、1190 × 740）

矢印の向きを変える処理で、同じ記号の削除と追加を連続実行していたため、確定すると矢印が消えていました。既存の記録があれば回転だけを更新します。

| 変更前 · `bf544f5f` | 変更後 · `14fb376d` |
| --- | --- |
| 2回目のドラッグが終わると、矢印が盤面と記録の両方から消えます。 | 右向きの矢印が下を向きます。大きさは新規配置用の70%に変わらず、元の150%を保ちます。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. 盤面の中央で右へドラッグし、赤い右向き矢印を150%の大きさで置きます。
2. 新規配置の大きさを70%に変え、同じマスから下へドラッグします。
3. 画面と記録を比較後、1回の取り消しで右向きに戻ること、やり直しで同じ結果になることを確認します。

[操作スクリプト](check.mjs) · [変更前の記録](before.json) · [変更後の記録](after.json)

2つの比較元で依存関係を準備し、別々のポートで開発サーバーを起動します。確認用のスクリプトはこのディレクトリにあります。次のコマンドはリポジトリ直下から実行します。

```sh
PLAYWRIGHT_CHANNEL=chrome node docs/qa/rotate-existing-arrow-20261216/check.mjs 5052 before .work/qa-232
PLAYWRIGHT_CHANNEL=chrome node docs/qa/rotate-existing-arrow-20261216/check.mjs 5053 after .work/qa-232
npm run test:run -- src/test/{arrowFlick,symbolSize,lineIdentity,directionalInputIdentity}.test.tsx src/test/{legacyLineHistory,lineRecordScope,mouseDownStrategies}.test.ts
node_modules/.bin/eslint --max-warnings=0 src/hooks/canvasInput/useSymbolArrowInput.ts src/hooks/tool-handlers/useElementToolHandler.ts src/store/slices/elementsSlice.ts src/store/slices/types.ts src/test/arrowFlick.test.tsx
npm run typecheck
node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/arrowFlick.test.tsx
git diff --check
QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5053 node_modules/.bin/playwright test e2e/keyboard-identity.spec.ts e2e/symbol-sizing.spec.ts e2e/symbol-sizing-production.spec.ts e2e/reference-mode.spec.ts
```

## 確認結果

当初の追加4件はすべて修正前に失敗しました。入力先や回転値の検査を追加し、修正後は7ファイル66件、キーボード、サイズ、参照モードのブラウザ試験28件、変更ファイルの ESLint と型検査が通過しました。

記号の記録IDと盤面の参照先を別々に扱い、編集可能な層と対象の種類を確かめます。同名の頂点、別レイヤー、不明な参照、入力途中の削除を検査しました。保存形式や通常のクリック入力は変更していません。方向パネルで色を変える操作は別経路です。

[比較元、画面のパスと画像の SHA-256](evidence.json)
