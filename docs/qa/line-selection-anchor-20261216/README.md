# 並べ替え後も同じ線を起点にShift選択する の確認

[Issue #222](https://github.com/logicpuzzle-app/puzzle-kit/issues/222) · 2026-12-16 · Chrome（日本語、1190 × 936）

前回のクリックで選んだ線の記録を保持し、Shiftクリックの時点で一覧のどの行にあるかを照合します。起点が削除された場合や複数の行に分かれた場合は、今回クリックした行から選択を始めます。

| 変更前 · `87e96498` | 変更後 · `91a95997` |
| --- | --- |
| 反転後の先頭1件だけが選択されます。 | 元の先頭まで全8件が選択され、盤面の外周にも反映されます。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. `slitherlink-opaque-board.json` を読み込み、制約用の表示を閉じて解答の線ツールに切り替えます。
2. 「統合」を外して1行目を選び、「行優先ソート」で順序を反転して新しい1行目をShiftクリックします。
3. 盤面と一覧を撮影します。さらに3行目をShiftクリックして同じ起点から6区間になることを確認します。

[操作スクリプト](check.mjs) · [変更前の記録](before.json) · [変更後の記録](after.json)

2つの比較元で依存関係を準備し、別々のポートで開発サーバーを起動します。確認用のスクリプトはこのディレクトリにあります。次のコマンドはリポジトリ直下から実行します。

```sh
PLAYWRIGHT_CHANNEL=chrome node docs/qa/line-selection-anchor-20261216/check.mjs 5052 before .work/qa-222
PLAYWRIGHT_CHANNEL=chrome node docs/qa/line-selection-anchor-20261216/check.mjs 5053 after .work/qa-222
npm run test:run -- src/test/lineSelectionAnchor.test.tsx src/test/areaIdentity.test.tsx src/test/lineOverlap.test.ts src/test/lineGroupHistory.test.tsx src/test/referenceMode.test.tsx src/test/boardReferencePolicy.test.ts
node_modules/.bin/eslint --max-warnings=0 src/components/panels/properties/FreeLineList.tsx src/test/lineSelectionAnchor.test.tsx
npm run typecheck
node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/lineSelectionAnchor.test.tsx
git diff --check
QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5053 node_modules/.bin/playwright test e2e/line-identity.spec.ts e2e/reference-mode.spec.ts
```

## 確認結果

修正前に7件が失敗し、うち削除と統合表示への変更時に範囲外を読む例外も検出しました。修正後は6ファイル44件、線と参照方式のブラウザ試験20件、型検査、変更ファイルの ESLint が通過しました。

起点の記録IDは現在のストア・文書・レイヤーの中だけで保持します。画像の比較と別に、同じIDを使った文書の再読み込み、レイヤーやストアの変更、統合で起点が一意に決まらない場合も検査しました。線自体の端点・記録順には変更を加えていません。

[比較元、画面のパスと画像の SHA-256](evidence.json)
