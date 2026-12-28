# 格子点を結ぶ線と、格子点に置く印を使う10種

[#730](https://github.com/logicpuzzle-app/puzzle-kit/issues/730) で[前回の469種](../diagonal-inputs-20261228/README.md)に10種を追加しました。対応パックを導入した検証版では、Engineの535種のうち479種をKit本体で開けます。共通盤面が455種、標準入力が24種です。

## 保存した盤面で試す

[パックを導入](../../rule-kit.md#checking-the-shared-input-palette)し、表のJSONをダウンロードします。Kitのルール一覧で「JSON を開く」を選び、そのファイルを読み込みます。練習問題は既存の10種について新たに作問しました。

| パズル | 盤面 | 未入力 | 途中 | 完成 | 誤答 |
| --- | --- | --- | --- | --- | --- |
| メジリンク | 3行3列 | [問題](mejilink/problem.json) | [1か所入力](mejilink/partial.json) | [正解](mejilink/answer.json) | [1か所変更](mejilink/vertexLine-error.json) |
| へやピン | 3行3列 | [問題](heyapin/problem.json) | [1か所入力](heyapin/partial.json) | [正解](heyapin/answer.json) | [1か所変更](heyapin/vertexMark-error.json) |
| デコレーションツリー | 2行2列 | [問題](decoration-tree/problem.json) | [1か所入力](decoration-tree/partial.json) | [正解](decoration-tree/answer.json) | [1か所変更](decoration-tree/vertexLine-error.json) |
| クロスウォール | 2行2列 | [問題](crosswall/problem.json) | [1か所入力](crosswall/partial.json) | [正解](crosswall/answer.json) | [1か所変更](crosswall/vertexLine-error.json) |
| サイトライン | 3行3列 | [問題](line-of-sight/problem.json) | [1か所入力](line-of-sight/partial.json) | [正解](line-of-sight/answer.json) | [1か所変更](line-of-sight/vertexLine-error.json) |
| Diamond Chain | 3行4列 | [問題](diamond-chain/problem.json) | [1か所入力](diamond-chain/partial.json) | [正解](diamond-chain/answer.json) | [1か所変更](diamond-chain/vertexMark-error.json) |
| マイオピア | 3行3列 | [問題](myopia/problem.json) | [1か所入力](myopia/partial.json) | [正解](myopia/answer.json) | [1か所変更](myopia/vertexLine-error.json) |
| リデンプション | 3行3列 | [問題](redemption/problem.json) | [1か所入力](redemption/partial.json) | [正解](redemption/answer.json) | [1か所変更](redemption/vertexLine-error.json) |
| Sheep Wolf Slitherlink | 3行3列 | [問題](sheep-wolf-slitherlink/problem.json) | [1か所入力](sheep-wolf-slitherlink/partial.json) | [正解](sheep-wolf-slitherlink/answer.json) | [1か所変更](sheep-wolf-slitherlink/vertexLine-error.json) |
| ベンズループ | 3行3列 | [問題](venn/problem.json) | [1か所入力](venn/partial.json) | [正解](venn/answer.json) | [1か所変更](venn/vertexLine-error.json) |

| ファイル | 途中チェック | 解答判定 |
| --- | --- | --- |
| 問題・途中 | 矛盾なし | 不正解 |
| 正解 | 矛盾なし | 正解 |
| 誤答 | 矛盾あり | 不正解 |

「問題」を開いて作問に切り替え、「解く」を押すと10問とも唯一解を確認できます。自分で作る場合は「作問する」で開き、「グリッド設定」で上表の行数・列数にします。行は上から、列は左から数えます。

「×」はその辺を使わない、またはその点に印を置かないという入力です。「消す」を使うと未入力に戻ります。固定された辺や点は入力できません。

## メジリンク

**作問**　縦の境界をすべて入れて、1列ずつ3部屋に分けます。上辺の一番左を開口にします。

**正解**　右の2列をまとめて囲む長方形を引きます。開口がある左端の列には線を引きません。

**誤答**　[保存例](mejilink/vertexLine-error.json)では上辺中央の線を×に変更しました。

| 専用画面の例題1 | Kitの例題1 | 練習問題の作問 | 練習問題の正解 |
| --- | --- | --- | --- |
| ![メジリンクの専用画面の例題1](mejilink/before.png) | ![メジリンクのKitの例題1](mejilink/after.png) | ![メジリンクの練習問題の作問](mejilink/editor.png) | ![メジリンクの練習問題の正解](mejilink/answer.png) |

## へやピン

**作問**　「2部屋以上に触れる点だけにピンを置く」を選び、9マスを一部屋ずつに区切ります。四隅に1、中央に4、残りの4マスに2を置きます。

**正解**　中央のマスの四隅にピンを置きます。端の各部屋は2本、角の各部屋は1本に触れます。

**誤答**　[保存例](heyapin/vertexMark-error.json)では中央のマスの左上のピンを×に変更しました。

| 専用画面の例題1 | Kitの例題1 | 練習問題の作問 | 練習問題の正解 |
| --- | --- | --- | --- |
| ![へやピンの専用画面の例題1](heyapin/before.png) | ![へやピンのKitの例題1](heyapin/after.png) | ![へやピンの練習問題の作問](heyapin/editor.png) | ![へやピンの練習問題の正解](heyapin/answer.png) |

## デコレーションツリー

**作問**　上辺の左端を黄、中央を黒にします。下辺の中央をマゼンタ、右端をシアンにします。

**正解**　黒い点から黄を左へ、シアンを右へ引き、シアンを右下まで延ばします。マゼンタは黒から下、左、下、右の順に1区間ずつ進めます。

**誤答**　[保存例](decoration-tree/vertexLine-error.json)では左上の黄の枝を×に変更しました。

| 専用画面の例題1 | Kitの例題1 | 練習問題の作問 | 練習問題の正解 |
| --- | --- | --- | --- |
| ![デコレーションツリーの専用画面の例題1](decoration-tree/before.png) | ![デコレーションツリーのKitの例題1](decoration-tree/after.png) | ![デコレーションツリーの練習問題の作問](decoration-tree/editor.png) | ![デコレーションツリーの練習問題の正解](decoration-tree/answer.png) |

## クロスウォール

**作問**　左上と右下に面積の1を置き、右上と左下に深さの0を置きます。

**正解**　左上と右下のマスの四辺に線を引きます。中央の交差点では両方の線が直進し、全体で一つの輪になります。

**誤答**　[保存例](crosswall/vertexLine-error.json)では左上のマスの上辺を×に変更しました。

| 専用画面の例題1 | Kitの例題1 | 練習問題の作問 | 練習問題の正解 |
| --- | --- | --- | --- |
| ![クロスウォールの専用画面の例題1](crosswall/before.png) | ![クロスウォールのKitの例題1](crosswall/after.png) | ![クロスウォールの練習問題の作問](crosswall/editor.png) | ![クロスウォールの練習問題の正解](crosswall/answer.png) |

## サイトライン

**作問**　上段の左から「→3」「↑3」「↓3」、中段左に「←3」、下段中央に「↓3」、右下に「←？」を置きます。

**正解**　外枠の12辺すべてを使って輪を作ります。左向きの？の先にも線が1本あります。

**誤答**　[保存例](line-of-sight/vertexLine-error.json)では左上のマスの上辺を×に変更しました。

| 専用画面の例題1 | Kitの例題1 | 練習問題の作問 | 練習問題の正解 |
| --- | --- | --- | --- |
| ![サイトラインの専用画面の例題1](line-of-sight/before.png) | ![サイトラインのKitの例題1](line-of-sight/after.png) | ![サイトラインの練習問題の作問](line-of-sight/editor.png) | ![サイトラインの練習問題の正解](line-of-sight/answer.png) |

## Diamond Chain

**作問**　下段を左から1、無印の壁、1、1とします。上の2行は空けておきます。

**正解**　左上の2行2列と右上の2行2列の中心にひし形を置きます。中央で二つのひし形の先端が接します。

**誤答**　[保存例](diamond-chain/vertexMark-error.json)では左のひし形を×に変更しました。

| 専用画面の例題1 | Kitの例題1 | 練習問題の作問 | 練習問題の正解 |
| --- | --- | --- | --- |
| ![Diamond Chainの専用画面の例題1](diamond-chain/before.png) | ![Diamond ChainのKitの例題1](diamond-chain/after.png) | ![Diamond Chainの練習問題の作問](diamond-chain/editor.png) | ![Diamond Chainの練習問題の正解](diamond-chain/answer.png) |

## マイオピア

**作問**　四隅では外枠に向かう2方向に塗りつぶした矢印、内側の2方向に白抜きの矢印を置きます。中央には両方の矢印を4方向ずつ重ねます。

**正解**　外枠を一周します。中央から線までの距離は4方向とも同じです。

**誤答**　[保存例](myopia/vertexLine-error.json)では左上のマスの上辺を×に変更しました。

| 専用画面の例題1 | Kitの例題1 | 練習問題の作問 | 練習問題の正解 |
| --- | --- | --- | --- |
| ![マイオピアの専用画面の例題1](myopia/before.png) | ![マイオピアのKitの例題1](myopia/after.png) | ![マイオピアの練習問題の作問](myopia/editor.png) | ![マイオピアの練習問題の正解](myopia/answer.png) |

## リデンプション

**作問**　上辺の左から2番目と左辺の上から2番目の格子点に3を置きます。それぞれの向かい側に？、右下に0を置きます。

**正解**　3と向かい側の？を長さ3の直線で結び、盤内で十字に交差させます。

**誤答**　[保存例](redemption/vertexLine-error.json)では横線の左端の1区間を×に変更しました。

| 専用画面の例題1 | Kitの例題1 | 練習問題の作問 | 練習問題の正解 |
| --- | --- | --- | --- |
| ![リデンプションの専用画面の例題1](redemption/before.png) | ![リデンプションのKitの例題1](redemption/after.png) | ![リデンプションの練習問題の作問](redemption/editor.png) | ![リデンプションの練習問題の正解](redemption/answer.png) |

## Sheep Wolf Slitherlink

**作問**　左上と中段の左・中央に2、右下に0を置きます。上段中央に羊、右上と左下に狼を置きます。

**正解**　左上の2行2列を囲みます。羊が輪の内側、狼2頭が外側になります。

**誤答**　[保存例](sheep-wolf-slitherlink/vertexLine-error.json)では左上のマスの上辺を×に変更しました。

| 専用画面の例題1 | Kitの例題1 | 練習問題の作問 | 練習問題の正解 |
| --- | --- | --- | --- |
| ![Sheep Wolf Slitherlinkの専用画面の例題1](sheep-wolf-slitherlink/before.png) | ![Sheep Wolf SlitherlinkのKitの例題1](sheep-wolf-slitherlink/after.png) | ![Sheep Wolf Slitherlinkの練習問題の作問](sheep-wolf-slitherlink/editor.png) | ![Sheep Wolf Slitherlinkの練習問題の正解](sheep-wolf-slitherlink/answer.png) |

## ベンズループ

**作問**　左上と左下をシアン、右上と右下をマゼンタ、中央を白にします。

**正解**　左端と右端の列を、それぞれ別の縦長の輪で囲みます。白はどちらの輪にも入りません。

**誤答**　[保存例](venn/vertexLine-error.json)では左上のマスの上辺を×に変更しました。

| 専用画面の例題1 | Kitの例題1 | 練習問題の作問 | 練習問題の正解 |
| --- | --- | --- | --- |
| ![ベンズループの専用画面の例題1](venn/before.png) | ![ベンズループのKitの例題1](venn/after.png) | ![ベンズループの練習問題の作問](venn/editor.png) | ![ベンズループの練習問題の正解](venn/answer.png) |

## 確認範囲

| パズル | 基本例題 | ヒントの延べ入力数 | 入力の種類 | CLI・WASMの応答照合 |
| --- | ---: | ---: | ---: | ---: |
| メジリンク | 50 | 2,802 | 2 | 251 |
| へやピン | 50 | 7,144 | 9 | 251 |
| デコレーションツリー | 50 | 3,154 | 7 | 251 |
| クロスウォール | 32 | 431 | 26 | 161 |
| サイトライン | 50 | 2,087 | 33 | 251 |
| Diamond Chain | 50 | 980 | 6 | 251 |
| マイオピア | 50 | 542 | 73 | 251 |
| リデンプション | 30 | 143 | 7 | 151 |
| Sheep Wolf Slitherlink | 50 | 2,551 | 6 | 251 |
| ベンズループ | 20 | 173 | 8 | 101 |
| **合計** | **432** | **20,007** | **177** | **2,170** |

- 基本例題に現れるヒント177通りをPC幅とタッチ操作で入力しました。例題1では計493か所に解答し、正誤判定、仮置き、消去、元に戻す、やり直す、保存、再読込と解答表示を確認しました。英語表示でも同じ問題を試しました。
- 練習問題の40ファイルをPC幅とタッチ操作でそれぞれ保存し、計80ファイルを開き直しました。途中チェック、解答判定と未入力20ファイルの唯一解の確認で、CLIとWASMの180応答が一致しました。
- 画像はローカルのブラウザーで撮影しました。PC幅ではChromium、スマートフォン幅ではWebKitを使いました。今回の10種はEngineパックで判定します。Kitの標準入力で利用できるsolver-kitの対応種数に変更はありません。
