# 自動保存した盤面で選択カーソルを確認する

[Issue #503](https://github.com/logicpuzzle-app/puzzle-kit/issues/503)　[実測値と画像のハッシュ](./evidence.json)

通常エディタで選んだ色と太さを、盤面の自動保存後も維持する。青（#0000ff）・8pxに変更し、再読込後に「塗り」と「数字」をそれぞれ選ぶ。比較画像では上から2段目、左から3列目の枠に注目する。左隣の黒マスは自動保存から復元したもの。

| 日本語の Chromium | 修正前の `1ce07a7b` | 修正後の `90b4a416` |
| --- | --- | --- |
| 塗り | ![緑で太さ3の枠](./before-ja-surface.png) | ![青で太さ8の枠](./after-ja-surface.png) |
| 数字 | ![数字の周りが緑で太さ3](./before-ja-number.png) | ![数字の周りが青で太さ8](./after-ja-number.png) |

| 英語の WebKit | Before | After |
| --- | --- | --- |
| Surface | ![3px green selection](./before-en-surface.png) | ![8px blue selection](./after-en-surface.png) |
| Number | ![3px green number cursor](./before-en-number.png) | ![8px blue number cursor](./after-en-number.png) |

## 再現手順

1. 新しいブラウザプロファイルで `/master` を開く。「問題」から「盤面」→「盤面スタイル」と進み、選択カーソルを青・太さ8にする。
2. 「塗り」で2行2列目を塗る。「数字」に切り替えて同じマスを選び、両方で青い枠を確認する。
3. ツール設定と盤面の両方が保存されるまで待つ。前者は最後の変更から約0.5秒、後者は約2秒。自動試験は時間で決め打ちせず、保存済みの色・太さと問題の塗りが1件であることを待つ。
4. 再読込し、先ほどの塗りを確認する。右隣のマスで「塗り」と「数字」を試す。1回目の再読込後の画面が上の表。
5. 塗り2件と次のツール設定の保存を確認して再読込し、さらに右のマスで同じ操作を繰り返す。修正前は設定が緑（#00A000）・3pxに戻り、その値が再保存された。修正後は両方の再読込で青・8pxを保持し、保存内容と画面表示が一致した。

## 確認した範囲

- 1240×820、表示倍率100%で撮影。フォントと画像の読込を待ち、選択枠の色と画面上の太さを調べた。日英の8枚を目視確認した。
- `e2e/cursor-style.spec.ts` では最初の再読込を検査する。修正前にデスクトップのChromiumとWebKitで再現し、修正後は両ブラウザのPC幅とモバイル幅で通過した。自動保存の容量不足、盤面ID、制約設定、復元後の取り消しを含めて18件を検査した。
- `src/test/constraintPersistence.test.ts` では、文書の優先、カーソル設定の片方しかない場合、不正な設定、復元後の書き戻しも確認する。文書内の制約や入力先に別の盤面の設定を混ぜない。

```sh
npm run test:unit -- src/test/constraintPersistence.test.ts
QA_INCLUDE_PRODUCTION_TESTS=1 npm run test:e2e -- e2e/cursor-style.spec.ts e2e/persistence.spec.ts e2e/constraint-settings-io.spec.ts e2e/autosave-quota.spec.ts e2e/board-id-persistence.spec.ts --retries=0
```

ローカルの試験用ブラウザで確認した。実機や本番での確認は含まない。
