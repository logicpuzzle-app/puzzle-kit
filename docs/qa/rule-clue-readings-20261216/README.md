# ヒントの読み替えを含む17集合を共通の盤面で開く

[Issue #319](https://github.com/logicpuzzle-app/puzzle-kit/issues/319) · 2026-12-16 · Chrome（日本語、1280 × 920）

Tapa Briquet を選んだ同じツリーの比較です。数字と記号を１項ずつ受け取る形式を追加しました。ヒントを左から連続した１桁の数として入力する従来の形式も使えます。

| 変更前 · `e950d7b6` | 変更後 · `4de4d434` |
| --- | --- |
| 埋め込みでプレイ・作問するボタンのみ。 | 例題の選択と「Kit本体で開く」を追加。埋め込みも利用可能。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. 各版に導入済みの Engine と Tapa 集を使う。`npm run rules:sync -- /path/to/puzzle-engine` と `npm run rules:tapa -- /path/to/tapa` を実行し、ルールDBに接続した状態で起動する。
2. `/rules/?rule=rule-0026&branch=rv-tapa-briquet` を開く。変更前は「例題を解く」、変更後は #1 を「Kit本体で開く」。途中チェック、空の解答の判定と作問画面での解析を行う。Neanderthal Tapa、Tapa ?、Wordic Tapa でも繰り返す。
3. 作問でヒントを選び `11`、`1,1` を順に適用。１つの数と２つの数が区別されることを確認。記号は読み方に応じて `+` や `?` を入力。戻す操作と保存・読込も確認する。
4. `npm run test:unit -- src/test/ruleRingCollection.test.ts` と `RULE_KIT_FULL_QA=1 npx playwright test e2e/rule-clue-readings.spec.ts e2e/rule-ring-collection.spec.ts` を実行。

## 操作画面

![変更前のスマホ幅](mobile-before.png)　![変更後のスマホ幅](mobile-after.png)

## 確認結果

- 新規17集合1,700問を含め、32集合の全例題3,200問でヒントの復元、編集・取り消し、唯一解、正答、１マス変更後の誤答、途中の可否を確認。WasmとCLIの16,000応答が一致。
- ４種類を幅1,280px・390pxで実際に開き、日英のルール文が各集合と一致。自作のテストでは全角入力・記号、最大８項、範囲外の拒否、桁数と描画位置、保存の往復も確認。
- 通常48集合1,827問、24プリセット、既存の変種90問を照合。追加条件４種40問も元の条件を維持。通常の操作４種類は２幅で変更前後の画面と結果が一致。
- 単体1,201件とブラウザ140件が成功。Lint対象2,354ファイルでエラー・警告０件。型検査、両ビルド、ESMと梱包検証に成功。

入力時にデータの形式を検査し、各ヒントの意味や解の有無は制約セットで判定します。ヒントを塗る４集合は [#320](https://github.com/logicpuzzle-app/puzzle-kit/issues/320) で扱います。共有DBは変更していません。

[比較元、画面のパスと画像の SHA-256](evidence.json)
