# パズルの書き出しと旧形式変換を型で検査できるようにする

[Issue #192](https://github.com/logicpuzzle-app/puzzle-kit/issues/192) · `feature/lint-file-layers`

問題・解答の各要素に応じて、保存時に省略できる層と、読み込み後に必ず決まる層を型で区別しました。盤外の行列ヒントと旧Tapaヒントにも型を定義し、方向付き数字の移行では元の入力を変更しません。Penpaとpuzz.linkの未使用の変換関数を除きました。

盤面参照と注記の記録キーを区別して問題・解答ごとに保持します。旧形式の線は従来どおり衝突時に記録キーだけを再発行します。未解決の参照を座標から補完せず、保存形式とセッションをまたぐ履歴の扱いを保ちます。

## 静的検査の結果

変更した JavaScript・TypeScript ファイルを同じ ESLint で検査し、結果をブラウザで撮影しました。両方の版に存在するファイル、新規追加または分割したファイルをそれぞれの版で検査します。対象の指摘が統合前の一覧と、ファイル・行・列・ルール・重要度で一致することを確認しました。

| 修正前 · `5f2be37d` | 修正後 · `3558f4ea` |
| --- | --- |
| エラー30件、警告0件 | エラー0件、警告0件 |
| ![修正前](before.png) | ![修正後](after.png) |

## 確認した動作とテスト

- `npm run test:run -- src/test/fileLayers.test.ts src/test/puzzleSession.test.ts src/test/export.test.ts src/test/directional src/test/penpa src/test/puzzlink-import.test.ts src/test/ruleClues.test.tsx src/test/lineRecordScope.test.ts src/test/referenceMode.test.tsx src/test/topologyPersistence.test.ts src/test/multicolorLayerExport.test.ts` は154件通過しました。
- `npm run typecheck` と変更ファイルの `eslint --max-warnings=0` が通りました。
- `node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client --noEmit --skipLibCheck src/test/fileLayers.test.ts src/test/multicolorLayerExport.test.ts` を確認しました。
- セルと頂点が同じキーを使う盤面、`__proto__` を含むレコード、旧形式の方向付きヒント、ヒントの移行、履歴、外部形式の例題を確認しました。代替コピーの成否は #213 に分けました。

## 画像を再取得する

リポジトリのルートで修正後の版を使用します。[共通の比較スクリプト](https://github.com/logicpuzzle-app/puzzle-kit/blob/63e6500367d60b628ace8743d6ec069a0147bac5/scripts/qa-eslint.mjs) は #187 で追加しました。

```sh
npm ci
npx playwright install chromium
mkdir -p .work
git show 63e6500367d60b628ace8743d6ec069a0147bac5:scripts/qa-eslint.mjs > .work/qa-eslint.mjs
node .work/qa-eslint.mjs 5f2be37daa55ef469d09b8cdaaf42b349fea4a09 3558f4ea0b981ffc3539af775e67131d670d868d 192 .work/qa-192
```

[診断結果と各画像の SHA-256](evidence.json)
