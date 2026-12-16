# Puzzle Kit 公開前の比較

[公開作業 #326](https://github.com/logicpuzzle-app/puzzle-kit/issues/326) · 2026-12-16 · Chrome 日本語

[本番のルール一覧](https://puzzle-kit.logicpuzzle.app/rules/) と同じ `/rules/` を、現行の配信と公開候補で開いた。左は公開前の本番URL、右は既存のFirebaseブラウザ設定を使ってローカルで配信した静的ビルド。反映後の版と確認結果は公開作業に記録する。

| 公開前の本番 | 公開候補 |
| --- | --- |
| モード選択画面を表示 | 採用済みの本文・制約・例題と作問や解答の操作を表示 |
| ![公開前のPC画面](before.png) | ![公開候補のPC画面](after.png) |
| ![公開前のスマホ画面](mobile-before.png) | ![公開候補のスマホ画面](mobile-after.png) |

## 公開範囲

- Kitの公開ドメインは既存のFirebase Hostingを使う。`/` から作問・ペイント・解答の各画面とルールデータベースを開ける。既存の `/master` と `/embedded.html` を含めて動作確認した。
- 現行の配信は2025年12月23日付。リモートに `main` が残っていなかったため、手元の `main` と過去の `origin/main` が一致する `09fc139e` を比較の起点にした。配信中だったコミットは特定できない。確認時点のHostingの版とHTMLのハッシュは[検証記録](evidence.json)にある。
- 比較の起点以降の統合には盤面の参照、編集・解答、保存と履歴、ペイント、ソルバー、組み込み用の入口、依存関係・テストの変更も含む。今回の公開対象はWebの配布物。利用者の保存データの一括変換、DB更新、Storageルールの反映、Functionsの更新、npmの配布は行わない。
- 公開候補は `cabc3dc4f0e717d588e0717a2f65bff2983dbac4` のクリーンな状態から作成。以降の差分はテスト・QA記録だけ。配布物1,805ファイルのSHA-256を採取した。公開前に `release.json` 以外を `main` からビルドしたファイルと照合する。

## 確認した操作

1. [公開用ビルドの手順](../../rule-kit.md#publishing-the-catalog-on-firebase-hosting) に従い、ビルドと検証用サーバーを起動する。幅1,280×900と390×855でトップとルール一覧を開く。
2. `/rules/?rule=rule-0008` で採用済み本文と生成文を確認し、例題を開いて作問・解析・解答を試す。`/rules/?rule=rule-0026&branch=rv-tapa-islands` で変種を選び、例題と盤面の条件を確認する。
3. `/rules/?view=changes` でKit本体と埋め込みの件数を確認する。ファイルを読み込んで「ルール付き保存」で再開し、変更した解答を提出する。
4. 公開時はリリースPRのマージ後に、対象の `main` からだけビルドする。通常URLと再取得したURLで `/release.json` と本体、ルール一覧、両方の判定パックを照合する。

| トップ画面の公開候補 | スマホ幅の公開候補 |
| --- | --- |
| ![トップ画面](home-after.png) | ![スマホ幅のトップ画面](home-mobile-after.png) |

## 確認結果

- 公開済みの採用本文922件を照合。統合後1,324件のうち、本体で作問・解答・解析108件、埋め込み568件、手動確認648件。Tapa集141種類はこの集計に含む。
- Engineの535集合と例題25,898問、Tapa集の141集合と14,100問の配布パックを確認。Tapa集の全問をCLIとWasmで再検証。履歴、審査メモ、作問用の候補、開発用の画面は配布物に含めていない。
- ルール画面192件が成功。配布版の既存画面の試験は171件が成功、タッチ専用の１件はタッチなしの端末で対象外としてモバイルで確認。単体1,210件、配信条件２件、型検査、Lint、ESMと梱包検査が成功。

## 段階ごとの比較

| 順番 | 変更前後の画像と再現手順 | 課題 |
| --- | --- | --- |
| 1 | [線の判定と復元](../rule-line-slots-20261216/README.md) | [#304](https://github.com/logicpuzzle-app/puzzle-kit/issues/304) |
| 2 | [解答ツールと線の入力先](../rule-path-actions-20261216/README.md) | [#306](https://github.com/logicpuzzle-app/puzzle-kit/issues/306) |
| 3 | [途中チェックと提出](../rule-answer-state-20261216/README.md) | [#307](https://github.com/logicpuzzle-app/puzzle-kit/issues/307) |
| 4 | [解析結果の照合](../rule-solution-layers-20261216/README.md) | [#308](https://github.com/logicpuzzle-app/puzzle-kit/issues/308) |
| 5 | [変種の例題をKit本体で開く](../rule-branch-examples-20261216/README.md) | [#310](https://github.com/logicpuzzle-app/puzzle-kit/issues/310) |
| 6 | [ルール定義の読み込みを分離](../rule-library-entry-20261216/README.md) | [#312](https://github.com/logicpuzzle-app/puzzle-kit/issues/312) |
| 7 | [アプリとライブラリの出力先を分離](../rule-package-contents-20261216/README.md) | [#314](https://github.com/logicpuzzle-app/puzzle-kit/issues/314) |
| 8 | [Tapaの連続数をKitの盤面で編集](../rule-ring-board-20261216/README.md) | [#315](https://github.com/logicpuzzle-app/puzzle-kit/issues/315) |
| 9 | [ルールを読みながら盤面の端まで操作](../rule-board-viewport-20261216/README.md) | [#317](https://github.com/logicpuzzle-app/puzzle-kit/issues/317) |
| 10 | [11と1,1を区別して入力](../rule-clue-readings-20261216/README.md) | [#319](https://github.com/logicpuzzle-app/puzzle-kit/issues/319) |
| 11 | [数字のあるマスも塗れる４集合](../rule-shadable-clues-20261216/README.md) | [#320](https://github.com/logicpuzzle-app/puzzle-kit/issues/320) |
| 12 | [保存した盤面をルールDBから再開](../rule-board-reader-20261216/README.md) | [#322](https://github.com/logicpuzzle-app/puzzle-kit/issues/322) |
| 13 | [ルールと一緒に盤面を保存](../rule-board-writer-20261216/README.md) | [#323](https://github.com/logicpuzzle-app/puzzle-kit/issues/323) |
| 14 | [公開ルール一覧を同梱](../rule-hosting-release-20261216/README.md) | [#325](https://github.com/logicpuzzle-app/puzzle-kit/issues/325) |
| 15 | [どのポートでも同じワーカーを検証](../rule-worker-check-20261216/README.md) | [#328](https://github.com/logicpuzzle-app/puzzle-kit/issues/328) |
