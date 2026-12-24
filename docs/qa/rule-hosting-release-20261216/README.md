# 公開用ビルドに採用済みのルール一覧を含める

[Issue #325](https://github.com/logicpuzzle-app/puzzle-kit/issues/325) · 2026-12-16 · Chrome（日本語、1280 × 900）

同じ「ぬりかべ」のページを、同じ判定パックを入れた静的ビルドで比較しました。公開用ビルドでは、条件から生成したルール文の上に採用済みのルール文が表示されます。

| 変更前 · `82932863` | 変更後 · `cabc3dc4` |
| --- | --- |
| 制約カタログ676件。生成した文を表示。 | 統合した一覧1,324件。採用済み本文と生成文を同じ画面で確認。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. [配信用ビルドの手順](../../rule-kit.md#publishing-the-catalog-on-firebase-hosting) に従い、公開済みデータを取り込んだ Engine と Tapa集を準備する。
2. 変更前は `npm run rules:sync -- /path/to/puzzle-engine` と `npm run rules:tapa -- /path/to/logicpuzzle-gym/tapa` の後で `npm run build`。変更後は `npm run build:hosting -- /path/to/puzzle-engine /path/to/logicpuzzle-gym` でビルドする。
3. `npm run preview` で `/rules/?rule=rule-0008` を開く。表示件数と本文、リンクした条件を確認する。「改修点一覧」で本体と埋め込みの内訳を照合する。
4. `RULE_KIT_HOSTING=1` で `e2e/rule-database.spec.ts` を配布物に対して実行。初回の一覧取得に失敗しても盤面を開けること、再取得に失敗したときに選択中のファイルが残ることを確認する。

## 操作画面

![公開一覧を含めないビルドのスマホ幅](mobile-before.png)　![公開一覧を含めたビルドのスマホ幅](mobile-after.png)

## 確認結果

- 公開済み1,129件中、採用済み本文922件。同一版のハッシュと公開用の対応表を照合。統合後は本体108件、埋め込み568件、手動確認648件。合計1,324件。
- Engine の535集合と例題25,898問、Tapa集の141集合と14,100問を確認。Tapa集全問をWasmとCLIでそれぞれ再判定し失敗０件。通常例題４種の盤面画像と判定は２幅で一致。
- 型検査、単体1,209件、配信条件２件、アプリ・ライブラリのビルド、ESMと梱包確認に成功。クリーンな環境でLint対象2,361ファイル、エラー・警告０件。配布物1,805ファイルのパスとハッシュを記録。
- ChromeとWebKit、PC幅とスマホ幅で配布物のルール画面192件に成功。初回に開発専用の `harness.html` を要求したズーム試験４件は開発用サーバーで再実行し、他のズーム試験と合わせて８件成功。開発環境のルール・ファイル試験も44件成功。

本番用の設定で再ビルドした際も同じ画像と集計になりました。これらの比較画像はローカルの配布用ビルドです。別ポートでの既存のへやわけ試験は [#328](https://github.com/logicpuzzle-app/puzzle-kit/issues/328)、本番サイトの確認は [#326](https://github.com/logicpuzzle-app/puzzle-kit/issues/326) に記録します。DBへの書き込みはありません。

[比較元、画面のパスと画像の SHA-256](evidence.json)
