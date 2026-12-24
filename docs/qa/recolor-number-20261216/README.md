# 数字の再作成をやめ、選択した記録の色だけを変更する の確認

[Issue #221](https://github.com/logicpuzzle-app/puzzle-kit/issues/221) · 2026-12-16 · Chrome（日本語、1190 × 740）

パレットで色を変えると数字の記録が重複し、矢印数字のIDと属性が失われていました。選択の対象を現在の盤面で解決し、既存記録の色を更新します。候補や複数の線の色変更はまとめて取り消せます。

| 変更前 · `2d2972a8` | 変更後 · `3dcba20c` |
| --- | --- |
| 赤い5を1度消しても、下に重なった元の5が残ります。 | 5は1度で消え、下の矢印数字の色・方向・サイズ・属性が保たれます。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. 問題レイヤーの上に通常の5、下に角度37度の矢印数字3を置きます。
2. パレットで両方の色を赤に変え、記録の件数と元のIDを照合します。
3. 重なりを確認するため赤い5だけを1件削除して撮影し、3操作を取り消して元の状態を検査します。

[操作スクリプト](check.mjs) · [変更前の記録](before.json) · [変更後の記録](after.json)

2つの比較元で依存関係を準備し、別々のポートで開発サーバーを起動します。確認用のスクリプトはこのディレクトリにあります。次のコマンドはリポジトリ直下から実行します。

```sh
PLAYWRIGHT_CHANNEL=chrome node docs/qa/recolor-number-20261216/check.mjs 5052 before .work/qa-221
PLAYWRIGHT_CHANNEL=chrome node docs/qa/recolor-number-20261216/check.mjs 5053 after .work/qa-221
npm run test:run -- src/test/recolorNumber.test.tsx src/test/numberEntries.test.ts src/test/directionalClue.test.ts src/test/multicolorRibbon.test.tsx src/test/constraintPersistence.test.ts src/test/gridPointIdentity.test.tsx
node_modules/.bin/eslint --max-warnings=0 src/components/panels/properties/ColorSelector.tsx src/test/recolorNumber.test.tsx
npm run typecheck
node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/recolorNumber.test.tsx
git diff --check
QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5053 node_modules/.bin/playwright test e2e/number-history.spec.ts e2e/number-pad-history.spec.ts e2e/directional-identity.spec.ts
```

## 確認結果

修正前は新規11件中8件が失敗しました。修正後は6ファイル41件、数字と方向付き数字のブラウザ試験18件、型検査、変更ファイルの ESLint が通過しました。Chromeで色変更直後の記録件数は3件から2件、元のIDの維持数は1件から2件になりました。

位置は現在の盤面の選択から解決し、そのマスとデータレイヤーにある対象を更新します。中央・角・辺・候補・矢印数字、固定ヒント、別の層に同名の記録がある場合、取り消し・やり直し、保存した数字の再読込を検査しました。

[比較元、画面のパスと画像の SHA-256](evidence.json)
