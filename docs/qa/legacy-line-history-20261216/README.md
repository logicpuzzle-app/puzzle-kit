# 旧式の辺と壁を記録されたIDだけで取り消す の確認

[Issue #215](https://github.com/logicpuzzle-app/puzzle-kit/issues/215) · 2026-12-16 · Chrome（日本語、1190 × 740）

辺と壁の旧形式の履歴で、配置先から組み立てた別の線のIDを追加・削除していました。2経路で処理を共有し、指定のレイヤーと記録IDを保持します。配置先は対象の照合と描画に使います。

| 変更前 · `54f90275` | 変更後 · `549571cf` |
| --- | --- |
| 青い5区間の取り消しで、別の位置の橙色の5区間も消えます。 | 上の橙色の5区間が残り、青い5区間だけが消えます。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. `/master` で現在の盤面の辺を取得し、上下に5区間ずつ線を置きます。上の線には旧処理で誤って消える値を記録IDとして持たせます。
2. 下の5区間の追加を旧式の `createAddEdgeAction` で1操作として記録して取り消します。
3. 線の記録数と描画数を確認して撮影し、やり直して両方の線を確認します。

[操作スクリプト](check.mjs) · [変更前の記録](before.json) · [変更後の記録](after.json)

2つの比較元で依存関係を準備し、別々のポートで開発サーバーを起動します。確認用のスクリプトはこのディレクトリにあります。次のコマンドはリポジトリ直下から実行します。

```sh
PLAYWRIGHT_CHANNEL=chrome node docs/qa/legacy-line-history-20261216/check.mjs 5052 before .work/qa-215
PLAYWRIGHT_CHANNEL=chrome node docs/qa/legacy-line-history-20261216/check.mjs 5053 after .work/qa-215
npm run test:run -- src/test/legacyLineHistory.test.ts src/test/lineOverlap.test.ts src/test/referenceMode.test.tsx src/test/boardReferencePolicy.test.ts src/test/resizeReferences.test.ts src/test/boardRotation.test.ts
node_modules/.bin/eslint --max-warnings=0 src/store/actionExecutor.ts src/store/legacyLineHistory.ts src/store/slices/historySlice.ts src/test/legacyLineHistory.test.ts
npm run typecheck
node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/legacyLineHistory.test.ts
git diff --check
QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5053 node_modules/.bin/playwright test e2e/line-identity.spec.ts e2e/legacy-boundary-identity.spec.ts
```

## 確認結果

修正前に新規10件が失敗しました。修正後は6ファイル38件、型検査、変更ファイルの ESLint が通過しました。Chromium・WebKit で線と旧形式の境界の試験24件が通過しました。

テストでは旧式の操作を明示的に履歴に登録しました。通常の線ツールの追加経路とファイル形式は変更しません。同名IDを別レイヤーでも使い、現在の履歴の対象レイヤーにだけ変更が及ぶことを検査しました。

[比較元、画面のパスと画像の SHA-256](evidence.json)
