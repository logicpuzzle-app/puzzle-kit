# PRのQAでESLintをブラウザ試験と並列に実行する

[Issue #296](https://github.com/logicpuzzle-app/puzzle-kit/issues/296) · 2026-12-16 · Chrome（日本語、1280 × 900）

変更前と変更後のワークフローの実行項目を比較しました。下段は両画面で共通の対照試験です。同じ依存関係と設定を使い、エラーが残っていた版と現在のソースに対して静的検査を実行しました。

| 変更前 · `1a362f31` | 変更後 · `eb96a2a0` |
| --- | --- |
| verify の１ジョブ。旧版でエラー227件があっても、静的検査が実行されないためQAは成功しました。 | lint と verify の２ジョブ。ESLintの終了コードが１なら lint は失敗します。verify の時間枠は別です。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. [旧版 5f2be37d のQA](https://github.com/logicpuzzle-app/puzzle-kit/actions/runs/49567721632) の結果と [当時のワークフロー](https://github.com/logicpuzzle-app/puzzle-kit/blob/5f2be37daa55ef469d09b8cdaaf42b349fea4a09/.github/workflows/qa.yml) を確認します。
2. `git diff 5f2be37d 1a362f31 -- package.json package-lock.json eslint.config.js .github/workflows/qa.yml scripts/qa-check.mjs` で差分がないことを確認します。
3. 旧版と `1a362f31` のクリーンな作業ツリーを用意します。Node.js 24でそれぞれ `npm ci --ignore-scripts --no-audit --no-fund`、`npm run lint` を実行します。機械的に集計するには `npm run lint -- --format json --output-file /tmp/kit-lint.json` で版ごとに記録します。
4. このPRの [.github/workflows/qa.yml](../../../.github/workflows/qa.yml) と変更前を比較します。`lint` と `verify` の間に依存はなく、失敗の無視や条件付きのスキップも加えていません。PRのChecksで両方の結果を確認できます。
5. `node --test scripts/qa-check.test.mjs scripts/qa-prune.test.mjs` で既存のログと失敗時の挙動を確認します。

## 確認結果

- ESLint 9.39.1で旧版は1,223ファイル中105ファイルにエラー227件、警告48件、終了コード１。当初の275件と、パス・行・列・深刻度・ルール名・診断文の先頭を重複を含めて照合しました。
- 修正済みソースは1,343ファイル、エラー・警告・抑制は各０件、終了コード０。QAスクリプト関連のテストは６件成功。
- YAMLを読み取り、既存の verify、実行条件、権限、30分の上限が同じことを確認。検査の有無を調べる試験は変更前に失敗し、変更後に成功しました。

画像はワークフローの実ファイルとローカルの検査結果をブラウザで表示して撮影したものです。GitHub Actions上の結果はPRのChecksで確認できます。設定の追加によって実行される検査だけを比較しています。アプリの動作、既存の警告の扱い、ブランチ保護設定には変更を加えていません。

[比較元、画面のパスと画像の SHA-256](evidence.json)
