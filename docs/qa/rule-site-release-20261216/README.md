# Puzzle Kit 公開前の比較

[公開作業 #326](https://github.com/logicpuzzle-app/puzzle-kit/issues/326) · 2026-12-16撮影、12月17日再確認 · Chrome 日本語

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
- 公開候補は `d25b1ed3fa444cb2725cd32446f7712549ba812b` のクリーンな状態から作成。以降の差分はQA記録だけ。配布物1,805ファイルのSHA-256を採取した。公開前に `release.json` 以外を `main` からビルドしたファイルと照合する。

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
- ルール画面192件が成功。配布版の既存画面の試験は173件が成功、タッチ専用の１件はタッチなしの端末で対象外としてモバイルで確認。単体1,218件、配信条件２件、型検査、Lint、ESMと梱包検査が成功。

- 修正版をFirebase Hostingのローカル配信で確認した。1,805ファイルと26通りの画面パス・再取得を含む1,831件で、内容・形式・キャッシュ設定の不一致は0件。トップ、ルール一覧、ルール詳細のPC・スマホ画像6枚を最初の候補と比較した。各画像のSHA-256が一致した。
- 最初の候補 `7e72e600` では、幅390と1,310で1,324件すべてを操作した。組み込みの制約セットを含む676件で日英の4,788行と7,960組の対応を双方向に確認。採用本文のうち要素との対応が記録された304行も確認した。61本のツリーは親ルールと項目の両方を指定し、実行可能な354項目をすべて開いた。手動確認648件では本文とツールを表示し、記入に伴うチェックのリセットと作問・解答の切り替えを確認した。
- 本番のFirebaseブラウザ設定を使った最初の検証では、ローカルのアクセスでもAnalyticsの通信を観測した。試験アクセスが集計に含まれる可能性がある。以後の全件検査ではブラウザの外部通信を遮断し、ローカル配布物だけを参照する。

## 旧版からの読み込み

旧サイトの保存アイコンが生成する形式1.0.0のJSONと共有URLは、格子の参照方式を記録していなかった。
最初の公開候補の試験で、22種類の格子を3通りの方法で開くと、旧版と一致したのは正方形の3通りだけだった。
このため[第16段階の修正と比較資料](../legacy-nonsquare-import-20261217/README.md)を公開対象に含めた。
修正版は全66通りで元の格子と塗りが一致し、再保存後と自動保存からの再表示も確認した。
以前のファイルがもともと保持しなかった独自の変形や配置は対象外。

| 修正前の開発版で開いた六角格子 | 修正後に同じファイルを開いた結果 |
| --- | --- |
| ![塗りが表示されない](../legacy-nonsquare-import-20261217/before.png) | ![問題と解答がそれぞれのマスに復元される](../legacy-nonsquare-import-20261217/after.png) |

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
| 16 | [旧版のファイルと共有URLを復元](../legacy-nonsquare-import-20261217/README.md) | [#331](https://github.com/logicpuzzle-app/puzzle-kit/issues/331) |
