# 問題と解答で矢印や文字を使い分ける

[Issue #500](https://github.com/logicpuzzle-app/puzzle-kit/issues/500)　マカロ、遠い誓い、さしがね、NIKOJIを共通盤面で扱えます。タッチしたマスを選択したまま、キーボードで続けて入力できます。

## 試し方

1. マカロでは矢印の付いた黒いマスと、数字を入れる白いマスを区別します。遠い誓いでは問題の矢印を残し、解答に矢印や「矢印なし」を置けます。
2. さしがねの作問では矢印、丸、丸付き数字を使います。丸付き数字を取り除くと、数字を使わないエルートに切り替えられます。
3. NIKOJIでマスをタップしてから英字を入力します。大文字と小文字を区別します。対象外のマスにも対応します。

方向は四方向の記号と値で対応付けます。問題の矢印、解答の矢印、マスの文字は別々に検査し、記号の識別子からマスの位置を推定しません。

## 遠い誓いの例題1

変更前は収録先の専用画面、変更後はKitの共通盤面で開いています。変更前の画面では英語設定でも一部の操作やルールが日本語です。

| 変更前　日本語 390 × 855 | 変更後　日本語 390 × 855 |
| --- | --- |
| ![遠い誓いの例題1・日本語、専用画面](before-ja.png) | ![遠い誓いの例題1・日本語、共通盤面](after-ja.png) |

<details>
<summary>英語の画面</summary>

| 変更前　英語 1220 × 920 | 変更後　英語 1220 × 920 |
| --- | --- |
| ![遠い誓いの例題1・英語、専用画面](before-en.png) | ![遠い誓いの例題1・英語、共通盤面](after-en.png) |

</details>

## 確認結果

- マカロ、遠い誓い、さしがね、NIKOJIの各50問、計200問を検査し、解析や正誤判定など804応答がWasm版とネイティブCLI版で一致しました。
- 例題1を日本語と英語で表示し、幅390pxと1,220pxの両方をChromiumで比較しました。
- 作問と解答の切り替え、取り消し、保存・再読込を含む画面試験をChromiumとWebKitのPC・モバイル設定で確認しました。

## 再現に使った版

変更前 `af320616021f`、変更後 `b74d50467050`。配布パックを含むローカルビルドで確認しました。入力や比較画像の照合値は[evidence.json](evidence.json)に記録しています。

同じ版の配布パックを用意し、リポジトリのルートで実行します。手順は[ルールの追加と検証](../../rule-kit.md)を参照してください。

```sh
npm run test:run -- src/test/ruleDirectionLetters.test.ts
npm run build
npm run test:rules:offline -- e2e/rule-direction-letters.spec.ts
RULE_KIT_ENGINE_CASES=all RULE_KIT_TEST_ENGINE=/path/to/kgen npm run check:engine -- -t '^(makaro|toichika|sashigane|nikoji)$'
```
