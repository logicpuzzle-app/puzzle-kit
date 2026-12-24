# 記号と矢印・サーモの表示番号を盤面上の位置で決める の確認

[Issue #224](https://github.com/logicpuzzle-app/puzzle-kit/issues/224) · 2026-12-16 · Chrome（日本語、1190 × 928）

記録IDの文字順で決めていたプロパティの表示番号を、現在の盤面で解決した位置の上から下、同じ高さでは左から右の順にしました。盤面の回転も反映します。経路の先頭が重なるときは次の点を比較します。

| 変更前 · `fe34db05` | 変更後 · `2be54a9e` |
| --- | --- |
| 先頭の記号を160%にすると右下の赤い四角が大きくなります。 | 同じ操作で左上の青緑の円が大きくなります。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. 左上に円、右下に四角を置き、記録IDの文字順を配置と逆にします。同じ起点から2本の矢印を置きます。
2. 「サイズを変更する記号」の最初の記号を選び、160%を適用して撮影します。
3. 元に戻し、矢印のプロパティで同じ起点を持つ2本の表示順も照合します。

[操作スクリプト](check.mjs) · [変更前の記録](before.json) · [変更後の記録](after.json)

2つの比較元で依存関係を準備し、別々のポートで開発サーバーを起動します。確認用のスクリプトはこのディレクトリにあります。次のコマンドはリポジトリ直下から実行します。

```sh
PLAYWRIGHT_CHANNEL=chrome node docs/qa/annotation-display-order-20261216/check.mjs 5052 before .work/qa-224
PLAYWRIGHT_CHANNEL=chrome node docs/qa/annotation-display-order-20261216/check.mjs 5053 after .work/qa-224
npm run test:run -- src/test/annotationOrder.test.tsx src/test/boardReferencePolicy.test.ts src/test/gridControlDrafts.test.tsx src/test/boardRotation.test.ts src/test/areaIdentity.test.tsx src/test/referenceMode.test.tsx src/test/specialLayerIdentity.test.tsx
node_modules/.bin/eslint --max-warnings=0 src/components/panels/properties/SpecialEditPanel.tsx src/components/panels/properties/SymbolSizePanel.tsx src/test/annotationOrder.test.tsx src/test/boardReferenceRules.ts src/utils/annotationOrder.ts
npm run typecheck
node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/annotationOrder.test.tsx
git diff --check
QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5053 node_modules/.bin/playwright test e2e/special-tip.spec.ts e2e/special-touch.chromium-touch.spec.ts e2e/special-export.spec.ts e2e/symbol-sizing.spec.ts
```

## 確認結果

新規5件が修正前に失敗し、修正後は7ファイル26件とブラウザ試験21件が通過しました。マウス・タッチでの選択、拡縮、矢印の短縮、画像書き出し、型検査、変更ファイルの ESLint も確認しました。

セルと頂点が同じ名前でも種類と盤面を指定して位置を解決します。IDの置き換え、位置だけの変更、表示回転、同位置と未解決の参照を検査しました。記録と履歴の識別子やファイル形式に変更はありません。

[比較元、画面のパスと画像の SHA-256](evidence.json)
