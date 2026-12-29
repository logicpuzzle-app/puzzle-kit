# 黒マスと数字を入力する3種

[#724](https://github.com/logicpuzzle-app/puzzle-kit/issues/724) で、[前回の454種](../mixed-clues-20261228/README.md)に3種を追加しました。検証したEngineの535種中、Kit本体で開けるのは457種です。共通盤面が433種、標準入力が24種です。

## 盤面と判定を試す

[パックを導入](../../rule-kit.md#checking-the-shared-input-palette)してKitを開きます。下のリンク先でJSONをダウンロードし、ルール一覧の「JSON を開く」で読み込んでください。3問とも4行4列の練習問題です。

| パズル | 未入力 | 塗りだけ入力 | 完成 | 塗りを1か所変更 | 数字を1か所変更 |
| --- | --- | --- | --- | --- | --- |
| Falling Letters | [問題](falling-letters/problem.json) | [途中](falling-letters/partial.json) | [正解](falling-letters/answer.json) | [塗りの誤答](falling-letters/shade-error.json) | [数字の誤答](falling-letters/value-error.json) |
| Doppelblock | [問題](doppelblock/problem.json) | [途中](doppelblock/partial.json) | [正解](doppelblock/answer.json) | [塗りの誤答](doppelblock/shade-error.json) | [数字の誤答](doppelblock/value-error.json) |
| Japanese Sums | [問題](japanese-sums/problem.json) | [途中](japanese-sums/partial.json) | [正解](japanese-sums/answer.json) | [塗りの誤答](japanese-sums/shade-error.json) | [数字の誤答](japanese-sums/value-error.json) |

- 「問題」を開いて作問モードで「解く」を押すと、3問とも唯一解が得られます。
- 「問題」と「途中」は途中チェックで「矛盾なし」、解答判定で「不正解」です。「正解」は途中チェックで「矛盾なし」、解答判定で「正解」です。
- 右の2列は完成した盤面から1か所だけ変更しました。どちらも途中チェックで「矛盾あり」、解答判定で「不正解」です。

## 同じマスに2つの答えを入れる

1. 「黒く塗る」と「白い点」で、各マスの色を決めます。白と決めたマスには左下に点が付きます。
2. 白マスには数字、黒マスには「空き」を入力します。右下の×が「空き」を示します。消去で未入力に戻すと×が消えます。塗りと数字は別々に変更できます。
3. 問題で決まっている部分は入力できません。例えばFalling Lettersの固定の白マスでは白が確定していますが、数字は自分で入力します。

自分で作る場合は「作問する」で開き、「グリッド設定」で4行4列にします。行は上から、列は左から数えます。解答例の■は黒マスです。

## Falling Letters

「部屋の境界」で左上のマスの右辺と下辺に線を引きます。1行2列に固定の白マス、3行2列と4行4列に固定の黒マスを置きます。1行4列に2、4行3列に12を入れます。解答時に10と11は数字の入力欄から指定できます。

```text
 ■  1  ■  2
 3  4  5  6
 7  ■  8  9
10 11 12  ■
```

塗りの誤答では1行1列を白に、数字の誤答では1行2列の1を「空き」にしています。

| 専用画面の例題1 | Kitの例題1 | 練習問題の作問 | 練習問題の正解 |
| --- | --- | --- | --- |
| ![Falling Lettersの専用画面の例題1](falling-letters/before.png) | ![Falling LettersのKitの例題1](falling-letters/after.png) | ![Falling Lettersの練習問題の作問](falling-letters/editor.png) | ![Falling Lettersの練習問題の正解](falling-letters/answer.png) |

## Doppelblock（ビトゥイーン・サム）

4行3列に2を置きます。「外の合計」で上側の1列目に2、2列目に3、4列目に1、左側の1行目に0を入れます。ほかの外周は空欄です。0は2つの黒マスが隣り合い、間に数字が入らないことを示します。

```text
■ ■ 1 2
2 1 ■ ■
■ 2 ■ 1
1 ■ 2 ■
```

塗りの誤答では1行1列を白に、数字の誤答では1行3列の1を「空き」にしています。

| 専用画面の例題1 | Kitの例題1 | 練習問題の作問 | 練習問題の正解 |
| --- | --- | --- | --- |
| ![Doppelblockの専用画面の例題1](doppelblock/before.png) | ![DoppelblockのKitの例題1](doppelblock/after.png) | ![Doppelblockの練習問題の作問](doppelblock/editor.png) | ![Doppelblockの練習問題の正解](doppelblock/answer.png) |

## Japanese Sums

使う数字を1から3に設定し、2行2列に2、3行2列に3を置きます。「外枠の区間の和・？」で次の手掛かりを入れます。カンマは区間の区切り、`?` は合計が不明な区間です。右側と下側は空欄です。

| 入れる場所 | 1番目 | 2番目 | 3番目 | 4番目 |
| --- | --- | --- | --- | --- |
| 上側を左から | `1,5` | 空欄 | `6` | `4,2` |
| 左側を上から | `1,?` | `6` | 空欄 | `4,2` |

```text
1 ■ 2 3
■ 2 3 1
2 3 1 ■
3 1 ■ 2
```

塗りの誤答では1行2列を白に、数字の誤答では1行1列の1を「空き」にしています。

| 専用画面の例題1 | Kitの例題1 | 練習問題の作問 | 練習問題の正解 |
| --- | --- | --- | --- |
| ![Japanese Sumsの専用画面の例題1](japanese-sums/before.png) | ![Japanese SumsのKitの例題1](japanese-sums/after.png) | ![Japanese Sumsの練習問題の作問](japanese-sums/editor.png) | ![Japanese Sumsの練習問題の正解](japanese-sums/answer.png) |

## 確認した範囲

画像はスマホ幅のWebKitで撮影しました。左の2列が基本例題1、右の2列が練習問題です。PC幅のChromiumでの操作と英語版の表示も確認しました。実機での確認は含みません。

| パズル | 基本例題 | 手掛かりの箇所数 | 異なる入力パターン | CLIとWASMの一致件数 |
| --- | ---: | ---: | ---: | ---: |
| Falling Letters | 50 | 3,298 | 15 | 351 |
| Doppelblock | 50 | 1,540 | 44 | 351 |
| Japanese Sums | 50 | 1,091 | 257 | 351 |
| 合計 | 150 | 5,929 | 316 | 1,053 |

- puzzle-engine `0c26aa54` の基本例題から手掛かりを取り出し、すべての入力パターンをPCとタッチで再現しました。Doppelblockの7と8は10行10列、Japanese Sumsの5は使用数字を1から5に設定して試しました。
- 各種の基本例題1で塗りと数字を1か所ずつ変えた計6通りが不正解になることを確認しました。仮置き、消去、元に戻す、やり直す、保存と再読込も確認しました。
- 各練習問題の5状態を両方の画面で保存し、30ファイルを開き直しました。途中チェック、解答判定、未入力の6ファイルの解の確認でCLIとWASMの応答が66件とも一致しました。
- DoppelblockとJapanese Sumsでは各50問と練習問題各1問を標準入力でも確認しました。計102問の正解がsolver-kitと一致し、数字または塗りを変えた誤答も判別できました。
