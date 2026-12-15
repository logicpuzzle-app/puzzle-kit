# pzprv3 の縦横の×印をマス間の辺に表示する

[Issue #145](https://github.com/logicpuzzle-app/puzzle-kit/issues/145) · pzprv3 の読み込みと編集画面 · Chrome 159.0.8154.59 · 1120 × 720

ましゅの入力 `pzprv3/mashu/2/2/1 ./. 2/-1/1/-1 0/` を解析して編集画面で開きます。白丸の右と下に置いた×印の数と、下段の緑の線を確認します。

| 修正前 | 修正後 |
| --- | --- |
| 線だけが残り、×印がありません。 | 白丸の右と下に×印が1つずつ表示されます。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs pzpr-references 0178a693581e82dc0b890675f90bd733434fcd03 0ff7e60abd91a643cef814e2e003eb2984781a70` を実行します。
4. `npm run test:run -- src/test/pzprReferences.test.ts` の1件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/pzpr-references.mjs)
