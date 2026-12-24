# 矢印の線グループと方向を同じ操作で取り消せるようにする の確認

[Issue #231](https://github.com/logicpuzzle-app/puzzle-kit/issues/231) · 2026-12-16 · Chrome（日本語、1190 × 740）

線グループの作成、追加、分割、解除、削除に合わせて、所属と矢印の向きの変更を履歴に残します。描画を終えるときは自動グループ化までを1操作とし、選択範囲のプロパティもまとめて戻します。

| 変更前 · `aa5e0129` | 変更後 · `ede96c9c` |
| --- | --- |
| 解除の取り消しで下の矢印が消え、上の3区間は分離したままです。 | 上下の矢印がそれぞれ3区間のグループとして戻ります。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. 問題レイヤーで終点に矢印が付く線を選び、3区間の矢印を上下に1本ずつ描きます。
2. ストアの `removeLineGroup` で上のグループを解除し、選択を外して1回取り消した時点で撮影します。
3. さらに1回取り消してから2回やり直し、線の数・グループ数・参照先の欠落数を記録します。

[操作スクリプト](check.mjs) · [変更前の記録](before.json) · [変更後の記録](after.json)

2つの比較元で依存関係を準備し、別々のポートで開発サーバーを起動します。確認用のスクリプトはこのディレクトリにあります。次のコマンドはリポジトリ直下から実行します。

```sh
PLAYWRIGHT_CHANNEL=chrome node docs/qa/line-group-history-20261216/check.mjs 5052 before .work/qa-231
PLAYWRIGHT_CHANNEL=chrome node docs/qa/line-group-history-20261216/check.mjs 5053 after .work/qa-231
npm run test:run -- src/test/lineGroupHistory.test.tsx src/test/lineOverlap.test.ts src/test/interactionStateMachine.test.ts src/store/slices/elements/helpers/lines.test.ts src/test/resizeReferences.test.ts
node_modules/.bin/eslint --max-warnings=0 src/components/panels/properties/ToolPropertiesPanel.tsx src/hooks/interactionStateMachine.ts src/store/actionExecutor.ts src/store/actions.ts src/store/lineGroupHistory.ts src/store/slices/elementsSlice.ts src/store/slices/historySlice.ts src/test/lineGroupHistory.test.tsx
npm run typecheck
node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/lineGroupHistory.test.tsx
git diff --check
QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5053 node_modules/.bin/playwright test e2e/line-identity.spec.ts
```

## 確認結果

修正前は追加した11例が失敗。修正後はパネル上の一括反転も含む5ファイル56件、Chromium・WebKitのデスクトップとモバイルでの線の操作8件が通過しました。型検査と変更ファイルの ESLint も通過しました。画像の時点で線は3区間から6区間、参照切れは3件から0件に変わりました。

線とグループのIDは履歴を作った盤面とデータレイヤー内だけで参照します。別レイヤーに同名の線がある場合、取り消し後の書き出しと再読み込み、グループを持たない状態への復元も検査しました。

[比較元、画面のパスと画像の SHA-256](evidence.json)
