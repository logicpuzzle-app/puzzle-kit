# 不完全なBufferがあるブラウザでもPenpaのURLを取り込めるようにする の確認

[Issue #243](https://github.com/logicpuzzle-app/puzzle-kit/issues/243) · 2026-12-16 · Chrome（日本語、1190 × 740）

ブラウザで利用できる標準のatobを優先し、Node.jsのBufferだけがある環境ではfromが関数であることを確認します。型を明示して既存のESLint抑制を外しました。

| 変更前 · `c045ad72` | 変更後 · `2e8382fd` |
| --- | --- |
| 有効なURLを貼り付けても失敗を知らせるダイアログが開き、盤面は空です。 | 同じURLでインポートが成功し、問題に24個、解答に8個の記号が表示されます。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. リポジトリ内の `e2e/fixtures/penpa-battleships.url.txt` を使います。外部サイトに接続せず、同じページで通常のデコード結果を確認します。
2. `window.Buffer = {}` で不完全なポリフィルを再現します。「ファイル」の「Penpa/puzz.linkからインポート」で同じURLを入力します。
3. 通知と盤面を撮影し、問題と解答の記号数を確認します。

[操作スクリプト](check.mjs) · [変更前の記録](before.json) · [変更後の記録](after.json)

2つの比較元で依存関係を準備し、別々のポートで開発サーバーを起動します。確認用のスクリプトはこのディレクトリにあります。次のコマンドはリポジトリ直下から実行します。

```sh
PLAYWRIGHT_CHANNEL=chrome node docs/qa/penpa-base64-20261216/check.mjs 5052 before .work/qa-243
PLAYWRIGHT_CHANNEL=chrome node docs/qa/penpa-base64-20261216/check.mjs 5053 after .work/qa-243
npm run test:run -- src/test/{penpaBase64,penpaImportUrl,penpaCompat,penpaEditParity,penpaSerializer,penpaElements,penpaModes,battleshipImport}.test.ts
node_modules/.bin/eslint --max-warnings=0 src/test/penpaBase64.test.ts src/utils/penpaCompat.ts
npm run typecheck
node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom,node --noEmit --skipLibCheck src/test/penpaBase64.test.ts
git diff --check
QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5053 node_modules/.bin/playwright test e2e/battleship-symbols.spec.ts e2e/solver.spec.ts
```

## 確認結果

回帰試験7件のうち4件が修正前に失敗しました。修正後は8ファイル81件、インポートとソルバーのブラウザ試験30件が通過しました。型検査、変更ファイルの ESLint、ブラウザ用とNode.js用の復号、URL用の表記、欠けた機能、改行、不正な入力を検査しました。

この抑制は当初報告された227件には含まれていません。変更はPenpa URLの復号境界に限定しています。形式内の位置から盤面のセルや頂点への対応付け、ネイティブ保存と履歴は変更していません。

[比較元、画面のパスと画像の SHA-256](evidence.json)
