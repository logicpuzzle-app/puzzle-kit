# 六角形の互換用点配列に共有頂点を登録する の確認

[Issue #211](https://github.com/logicpuzzle-app/puzzle-kit/issues/211) · 2026-12-16 · Chrome（日本語、1190 × 740）

`generateHexGridPoints` が各マスの上端から時計回りに6個の頂点を参照するようにしました。同じ角に接するマスは1個の頂点を共有し、内側のマスに接する頂点は内側として扱います。

| 変更前 · `54f90275` | 変更後 · `54edb2f7` |
| --- | --- |
| 9マスとも中心しか描けず、周囲の頂点は0件です。 | 9マスで計30頂点を参照し、隣接する16組すべてが2頂点を共有します。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. 比較元ごとに `generateHexGridPoints(3, 3, 40, 2)` を呼び出します。
2. `centerList` の各中心を青で表示し、`surround` が参照する頂点だけを結びます。
3. 各マスの頂点数と、隣接するマスごとの共通頂点数を検査します。

[操作スクリプト](check.mjs) · [変更前の記録](before.json) · [変更後の記録](after.json)

2つの比較元で依存関係を準備し、別々のポートで開発サーバーを起動します。確認用のスクリプトはこのディレクトリにあります。次のコマンドはリポジトリ直下から実行します。

```sh
PLAYWRIGHT_CHANNEL=chrome node docs/qa/hex-surround-20261216/check.mjs 5052 before .work/qa-211
PLAYWRIGHT_CHANNEL=chrome node docs/qa/hex-surround-20261216/check.mjs 5053 after .work/qa-211
npm run test:run -- src/test/hexSurround.test.ts src/test/hexPoint.test.ts src/test/hexExtentIdentity.test.ts src/test/hexGridUtils.test.ts src/test/point.test.ts src/test/triPoint.test.ts src/test/pyramidPoint.test.ts src/test/boardReferencePolicy.test.ts
node_modules/.bin/eslint --max-warnings=0 src/test/hexSurround.test.ts src/types/hexPoint.ts
npm run typecheck
node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/hexSurround.test.ts
git diff --check
QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5053 node_modules/.bin/playwright test e2e/hex-extent-identity.spec.ts
```

## 確認結果

修正前は新規8件がすべて失敗しました。修正後は8ファイル53件、型検査、変更ファイルの ESLint が通過しました。余白なし・奇偶両方の余白、1行・1列、小数半径、外周、既存の辺の配列位置を含みます。通常の六角形入力と保存のブラウザ試験4件も別途通過しました。

画像はスクリプト内で生成した確認用ページです。互換APIの出力を直接描いています。通常のエディタは別の描画経路を使います。参照番号は呼び出しごとに生成する互換配列の内部だけで使い、盤面のIDとして扱いません。

[比較元、画面のパスと画像の SHA-256](evidence.json)
