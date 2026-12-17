# ブラウザの準備と検査の時間を分ける

[Issue #468](https://github.com/logicpuzzle-app/puzzle-kit/issues/468) · 2026-12-18 · Chrome（日本語、1160 × 840）

[PR #464の初回](https://github.com/logicpuzzle-app/puzzle-kit/actions/runs/50091027426/job/154436945071) は、ブラウザとOS依存の準備に23分54秒かかりました。検査開始から５分３秒で打ち切られ、[同じコミットの再実行](https://github.com/logicpuzzle-app/puzzle-kit/actions/runs/50091027426/job/154459098716) では合格しました。PC・モバイルの各ジョブに準備の遅れを吸収する時間を設けます。

| 変更前 · `49c04003` | 変更後 · `f897accf` |
| --- | --- |
| ジョブ全体が30分。試算では14分２秒超過します。 | 全体55分、準備と検査は各30分。試算では10分58秒残ります。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. 各版で `node --test scripts/qa-check.test.mjs scripts/qa-prune.test.mjs` を実行します。
2. `CI=1 npx playwright test --list --reporter=json` で全環境の一覧を取り、`--project=chromium --project=webkit` と `--project=mobile-chrome --project=mobile-webkit` の和と比較します。配布版は `--config=playwright.production.config.ts` を付けて別に収集します。
3. ワークフローをYAMLとして読み、`verify` と `mobile` の全体、`playwright install` と `qa:check` の上限を確認します。その他の設定が一致することも確認します。
4. PCジョブの初回の準備時間1,434秒と、再実行の総時間1,269秒から準備61秒を引いた値を合わせ、計2,642秒を各版の全体上限と比較します。

## 確認結果

両版ともQAスクリプト10件合格。検査一覧は開発版971件（PC 482件、モバイル489件）、配布版182件で一致し、重複もありません。ファイル、試験名、対象ブラウザ、期待結果、試験ごとの上限を比較しました。YAMLも６カ所の上限を除いて一致しました。`lint` は10分、`production` は30分で変更ありません。

画像は手元で集計した実測値と各版の設定を用いた比較表です。試算は変更後のCIの実行結果を示すものではありません。全体上限は準備・検査中も適用され、すべての環境で完走する保証はありません。アプリと共有DBは変更していません。

[比較元、画面のパスと画像の SHA-256](evidence.json)
