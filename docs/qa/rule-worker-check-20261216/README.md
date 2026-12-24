# 配布した判定器をポート番号とセルIDに依存せず検証する

[Issue #328](https://github.com/logicpuzzle-app/puzzle-kit/issues/328) · 2026-12-16 · Chrome（日本語、1250 × 252）

同じビルドを標準ポートとは異なる5112番で開き、同一のへやわけを解かせました。画像はPlaywrightの実行レポートです。

| 変更前 · `583f5a8c` | 変更後 · `5ecb5d2d` |
| --- | --- |
| 開発用のファイルを要求してワーカーを起動できない。 | 配布済みのワーカーが起動し、現在の盤面の右上に解答を確認。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. `npm ci` と `npm run build` を実行し、`npm run preview -- --host 127.0.0.1 --port 5112 --strictPort` で配布物を配信する。
2. `QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5112 npx playwright test e2e/solver.spec.ts --project=chromium --grep 'bundled Heyawake'` を実行し、HTMLレポートを開く。別の配布ディレクトリを使う場合は `QA_STATIC_DIR` にそのパスを指定する。
3. 4176番の同じ配布物と開発サーバーでも再実行する。変更後は添付した `solver-worker-url` と `bundled-worker-result` で実際のパスと判定結果を比較できる。
4. `npm run test:unit -- src/test/externalBoardSlots.test.ts src/test/solverWorker.test.ts src/test/workerBoard.test.ts src/test/solverGridReferences.test.ts` を実行する。

## 確認結果

- へやわけの２×２の例題は変更前に5112番で失敗し、4176番と開発用の5113番で成功。変更後は３か所で成功。配布版の２ポートとも同じファイルを使い、開発用はソースのワーカーを使用。
- へやわけとぬりかべの正解を、対象盤のセルの対応で検査。IDだけを変更した場合、同じIDの移動、セルと頂点の同名、位置の欠落・重複、余白、古い判定対象を含む関連13件も成功。
- 通常例題４種の操作結果と画像が２幅で一致。単体1,210件と型検査、両ビルド、ESM・梱包検証に成功。Lint対象2,362ファイルでエラー・警告０件。
- 配布物のブラウザ試験171件成功。タッチ専用の１件は非タッチ端末で対象外、モバイルで成功。ルール画面の試験も別途192件成功。

テストだけの変更です。既存の盤面やソルバーの挙動に変更はありません。

[比較元、画面のパスと画像の SHA-256](evidence.json)
