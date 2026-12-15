# 盤面の背景色と罫線の間に背景画像を1回だけ描く の確認

[Issue #205](https://github.com/logicpuzzle-app/puzzle-kit/issues/205) · 2026-12-16 · Chrome（日本語、1190 × 740）

白いマスが画像を覆っていた描画順を修正しました。正方形ではマスの背景と塗りの間に、その他の形ではマスの背景と罫線の間に画像を挿入します。画像とタイルはマウス操作を遮らず、台紙には盤面の設定色を使います。

| 変更前 · `54f90275` | 変更後 · `8b605923` |
| --- | --- |
| 通常画像を読み込んだ後も中央のマスが白いままです。 | 青い円と青緑の四角が見え、画像の上にも罫線が残ります。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. `/master` の初期盤面にスクリプト内の SVG を不透明度 0.85 で設定します。
2. 画像の中心を撮影し、タイル表示に切り替えて左上のタイルの中心も調べます。
3. 通常表示に戻して Topology を無効にし、画像レイヤーの数を確認します。画像を外して盤面が残ることを確認します。

[操作スクリプト](check.mjs) · [変更前の記録](before.json) · [変更後の記録](after.json)

2つの比較元で依存関係を準備し、別々のポートで開発サーバーを起動します。確認用のスクリプトはこのディレクトリにあります。次のコマンドはリポジトリ直下から実行します。

```sh
PLAYWRIGHT_CHANNEL=chrome node docs/qa/background-order-20261216/check.mjs 5052 before .work/qa-205
PLAYWRIGHT_CHANNEL=chrome node docs/qa/background-order-20261216/check.mjs 5053 after .work/qa-205
npm run test:run -- src/test/backgroundOrder.test.tsx src/test/backgroundImageLayer.test.tsx src/test/boardPreview.test.tsx src/test/boardLayoutIdentity.test.ts src/test/boardRotation.test.ts src/test/boardExtentIdentity.test.ts
node_modules/.bin/eslint --max-warnings=0 src/components/canvas/Grid.tsx src/components/canvas/HexGrid.tsx src/components/canvas/PuzzleCanvas.tsx src/components/canvas/SquareGrid.tsx src/components/canvas/TopologyGrid.tsx src/components/canvas/grid/BackgroundImageLayer.tsx src/test/backgroundOrder.test.tsx
npm run typecheck
node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/backgroundOrder.test.tsx
git diff --check
QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5053 node_modules/.bin/playwright test e2e/board-layout-identity.spec.ts e2e/board-rotation.spec.ts e2e/topology-issues.spec.ts
```

## 確認結果

修正前に失敗した8件を含めて6ファイル17件が通過しました。ブラウザ試験は配置・回転・書き出し・線入力の18件が通過しました。通常とタイルの中心はどちらも白から RGB(54, 133, 149) に変わり、Grid の画像は2枚から1枚になりました。型検査と変更ファイルの ESLint も通過しました。

正方形の両描画方式、六角形と三角形の両描画方式、ピラミッドの Topology、正方形のリサイズプレビューを検査しました。既存のパスと盤面の境界から描画し、セルID、保存形式、参照モードの変換は変更しません。

[比較元、画面のパスと画像の SHA-256](evidence.json)
