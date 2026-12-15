# 自動入力で辺の×を他の種類と区別し、右ドラッグで線が混ざる問題を修正 の確認

[Issue #229](https://github.com/logicpuzzle-app/puzzle-kit/issues/229) · 2026-12-16 · Chrome（日本語、1190 × 740）

×の追加・削除を決める処理と実際の編集で、同じ盤面・対象の種類・編集レイヤー・記号の用途を照合します。同じIDのセルや頂点にある×が辺の入力を妨げなくなります。

| 変更前 · `bf544f5f` | 変更後 · `edf8ad38` |
| --- | --- |
| セルの赤い×が辺の×と混同され、3辺には×が付きません。代わりに意図しない線が2本残ります。 | セルの赤い×が残り、3辺に緑の×が付きます。追加の線は0本です。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. テスト盤面のセルと辺の一つに同じ参照キーを持たせ、セルだけに赤い×を置きます。
2. シンプルループの解答で自動入力を使い、その辺を始点に3辺の中点を右ドラッグして撮影します。
3. 同じ経路をもう一度なぞり、セルの記録だけが残ることを確認します。修正後は1回ずつの取り消し・やり直しでも記録内容を照合します。

[操作スクリプト](check.mjs) · [変更前の記録](before.json) · [変更後の記録](after.json)

2つの比較元で依存関係を準備し、別々のポートで開発サーバーを起動します。確認用のスクリプトはこのディレクトリにあります。次のコマンドはリポジトリ直下から実行します。

```sh
PLAYWRIGHT_CHANNEL=chrome node docs/qa/cross-point-kind-20261216/check.mjs 5052 before .work/qa-229
PLAYWRIGHT_CHANNEL=chrome node docs/qa/cross-point-kind-20261216/check.mjs 5053 after .work/qa-229
npm run test:run -- src/test/{autoLineCross,lineIdentity,lineGestureState,lineGroupHistory,arrowFlick,directionalInputIdentity}.test.tsx src/test/{mouseDownStrategies,lineRecordScope}.test.ts
node_modules/.bin/eslint --max-warnings=0 src/hooks/tool-handlers/mouseDownStrategies.ts src/hooks/tool-handlers/toolHandlerUtils.ts src/hooks/tool-handlers/useElementToolHandler.ts src/hooks/useCanvasInputRouter.ts src/hooks/useCanvasInteraction.ts src/test/autoLineCross.test.tsx
npm run typecheck
node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/autoLineCross.test.tsx
git diff --check
QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5053 node_modules/.bin/playwright test e2e/line-identity.spec.ts e2e/tap-input.spec.ts e2e/keyboard-identity.spec.ts
```

## 確認結果

追加した13件のうち10件が修正前に失敗しました。修正後は8ファイル73件、線・タッチ・キー操作のブラウザ試験18件、変更ファイルの ESLint と型検査が通過しました。シンプルループとスリザーリンク、入力の中断、レイヤー変更、他の操作が保持する履歴グループも確認しました。

同じIDを異なる辺位置に割り当てた場合、セル・頂点との衝突、曖昧な旧記録、不明な参照、別レイヤー、別の用途の記号を検査しています。旧記録の種類を一意に解決できない場合は変更しません。盤面と保存形式に変更はありません。

[比較元、画面のパスと画像の SHA-256](evidence.json)
