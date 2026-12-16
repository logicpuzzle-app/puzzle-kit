# 白に固定する制約がなければヒントも塗れるようにする

[Issue #320](https://github.com/logicpuzzle-app/puzzle-kit/issues/320) · 2026-12-16 · Chrome（日本語、1280 × 920）

Twilight Tapa を選んだときの画面。ヒントのマスが白か黒かで数える色が変わります。インストール済みの制約、ワーカーの説明、例題ファイルの指定を照合します。

| 変更前 · `0fa881be` | 変更後 · `74d42acb` |
| --- | --- |
| 例題のプレイと作問は専用画面から。 | 例題番号を選び、Kit本体でヒントを塗れる。専用画面も利用可能。 |
| ![変更前](before.png) | ![変更後](after.png) |

## 再現手順

1. 各版に導入済みの Engine と Tapa 集を使う。`npm run rules:sync -- /path/to/puzzle-engine` と `npm run rules:tapa -- /path/to/tapa` を実行し、ルールDBに接続した状態で起動する。
2. `/rules/?rule=rule-0026&branch=rv-tapa-twilight` で変更前は「例題を解く」、変更後は #1 を「Kit本体で開く」。途中チェック、空の解答の判定、作問画面での解析を実行。Tapa In The Cave、Transparent Tapa、Tapa Rundweg も同様に操作する。
3. `e2e/rule-shadable-clues.spec.ts` の３×３の試験問題では左上の「３」だけを黒く塗る。白い文字に切り替わり、途中チェックと解答判定に成功する。取り消して再提出すると不正解になり、作問画面の解析でも左上が黒になる。
4. `npm run test:unit -- src/test/ruleRingCollection.test.ts` と `RULE_KIT_FULL_QA=1 npx playwright test e2e/rule-shadable-clues.spec.ts e2e/rule-ring-collection.spec.ts` を実行。

## 操作画面

![変更前のスマホ幅](mobile-before.png)　![変更後のスマホ幅](mobile-after.png)

## 確認結果

- 新規４集合400問を含め、36集合の全例題3,600問でヒントの復元、編集・取り消し、唯一解、正答、１マス変更後の誤答と途中の可否を確認。WasmとCLIの18,000応答が一致。
- 新規４種類を幅1,280px・390pxで操作。ルール文は日英とも各集合と一致。テストの初回はWebKitのSVGテキストの外接矩形がマスからずれたため、盤面から求めたマス中心を操作するよう修正し、４環境すべてで成功。
- 通常48集合1,827問、24プリセット、既存の変種90問を照合。追加条件４種40問も元の条件を維持。通常の操作４種類は２幅で画面と結果が一致。
- 単体1,203件とブラウザ144件に成功。Lint対象2,355ファイルでエラー・警告０件。型検査、両ビルド、ESMと梱包検証に成功。

複数の道具を使うものや異なる格子など、残りの105集合は専用画面で開きます。共有DBは変更していません。

[比較元、画面のパスと画像の SHA-256](evidence.json)
