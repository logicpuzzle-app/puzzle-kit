# 方向パネルで矢印の色・形・向きを同じ記録のまま編集する の確認

[Issue #249](https://github.com/logicpuzzle-app/puzzle-kit/issues/249) · 2026-12-16 · Chrome（日本語、1190 × 740）

色や向きの変更で既存の矢印を作り直していたため、1回の取り消しで矢印が消えていました。方向パネル、記号の選択、盤上の入力で矢印の種類の定義を共有し、対象をマス上の1件に絞って編集します。

| 変更前 · `f3a6c040` | 変更後 · `f708b024` |
| --- | --- |
| パレットで色を変えて1回取り消すと、矢印が消えます。元の矢印に戻すにはもう1回取り消す必要がありました。 | 1回で元の色の矢印に戻り、記号のIDと大きさを保ちます。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. 中央のマスで右へドラッグして、赤茶の矢印を置きます。
2. 方向パネルを開いたままパレットの赤をクリックして、記号のIDと色を照合します。
3. 1回だけ取り消して撮影し、やり直しで色変更後の記録に戻ることも確認します。

[操作スクリプト](check.mjs) · [変更前の記録](before.json) · [変更後の記録](after.json)

2つの比較元で依存関係を準備し、別々のポートで開発サーバーを起動します。確認用のスクリプトはこのディレクトリにあります。次のコマンドはリポジトリ直下から実行します。

```sh
PLAYWRIGHT_CHANNEL=chrome node docs/qa/direction-symbol-edit-20261216/check.mjs 5052 before .work/qa-249
PLAYWRIGHT_CHANNEL=chrome node docs/qa/direction-symbol-edit-20261216/check.mjs 5053 after .work/qa-249
npm run test:run -- src/test/{directionPanelIdentity,arrowFlick,symbolSize,directionalInputIdentity,multicolorRibbon,surfaceInputScope}.test.tsx src/test/{mouseDownStrategies,lineRecordScope}.test.ts
node_modules/.bin/eslint --max-warnings=0 src/components/panels/DirectionPanel.tsx src/components/panels/SymbolPanel.tsx src/hooks/tool-handlers/toolHandlerUtils.ts src/store/slices/elementsSlice.ts src/store/slices/types.ts src/test/directionPanelIdentity.test.tsx src/utils/directionSymbols.ts
npm run typecheck
node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/directionPanelIdentity.test.tsx
git diff --check
QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5053 node_modules/.bin/playwright test e2e/symbol-sizing.spec.ts e2e/symbol-sizing-production.spec.ts e2e/keyboard-identity.spec.ts e2e/reference-mode.spec.ts e2e/line-identity.spec.ts
```

## 確認結果

新規試験16件中15件が修正前に失敗しました。修正後は8ファイル71件、キーボード・サイズ変更・線・参照モードのブラウザ試験36件、変更ファイルの ESLint と型検査が通過しました。実際のパレットから色を変えて1回の取り消しでマス上に同じ矢印が戻ることも確認しました。

盤面・レイヤー・入力モードとカーソルを指定し、セルと同じIDの頂点や辺は変更しません。対象が重複、無効、未解決の場合や別文書へ移った場合は適用を止めます。履歴には変更前後の同じ記録を保存し、形から決まる用途のキーだけは形と一緒に更新します。独自のキー、旧データと保存形式は維持します。

[比較元、画面のパスと画像の SHA-256](evidence.json)
