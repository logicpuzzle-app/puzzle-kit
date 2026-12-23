# 手動確認で最初のチェック欄を押す

2026-12-24 · Playwright WebKit · 英語 · Desktop Safari と iPhone 13 の設定

`/rules?rule=rule-0012` から `e2e/fixtures/unknown-relation.json` を読み込み、描画用の盤面を開く。初めて「Review rules」を開いた直後に、1行目のチェック欄の中央を押した。

| 画面 | 変更前 `22d2bb2` | 変更後 `8467deb` |
| --- | --- | --- |
| デスクトップ | ![0件のまま](before-Desktop.png) | ![1件を確認済みに更新](after-Desktop.png) |
| モバイル | ![0件のまま](before-iPhone.png) | ![1件を確認済みに更新](after-iPhone.png) |

同じ位置にチェック欄が見えていても、変更前に中央で取得した要素はリスト項目の `li` だった。一度閉じて開き直すと再現しない場合がある。ラベルを行全体の幅の `inline-flex` に変更すると、初回から `input` が中央とその左右3pxで反応した。

- `e2e/rule-native-signature.spec.ts` で初回の中央の要素、マウスまたはタッチでのチェック、スペースキーでの解除を確認する。
- `e2e/rule-database.spec.ts` で2件のうち1件をチェック欄、もう1件をラベルから選び、盤面を編集すると確認数が0に戻ることを確認する。
