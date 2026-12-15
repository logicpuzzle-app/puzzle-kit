# 背景画像の有無が切り替わってもフックを同じ順で呼び出す

[Issue #189](https://github.com/logicpuzzle-app/puzzle-kit/issues/189) · `feature/lint-background-hooks`

画像なし、通常表示、タイル表示を分け、表示ごとに常に同じ順でフックを呼び出します。別の画像に切り替えるときは寸法を引き継がず、古い読み込みの完了を無視します。

盤面・保存データの形式、参照の寿命、旧形式の解決方法、履歴は変更していません。

## 静的検査の結果

変更した JavaScript・TypeScript ファイルを同じ ESLint で検査し、結果をブラウザで撮影しました。両方の版に存在するファイル、新規追加または分割したファイルをそれぞれの版で検査します。対象の指摘が統合前の一覧と、ファイル・行・列・ルール・重要度で一致することを確認しました。

| 修正前 · `5f2be37d` | 修正後 · `60eb714c` |
| --- | --- |
| エラー4件、警告0件 | エラー0件、警告0件 |
| ![修正前](before.png) | ![修正後](after.png) |

### 編集画面の比較

既定の白いマスが画像を隠す現象（[#205](https://github.com/logicpuzzle-app/puzzle-kit/issues/205)）と区別するため、両版ともマスの背景色を透明にしてテスト用の図形を表示しました。通常表示の画像の SHA-256 は両版で同じでした。

| 通常表示 | タイルに変更した直後・修正前 | タイルに変更した直後・修正後 |
| --- | --- | --- |
| ![通常表示](before-single.png) | ![Reactのエラーで編集画面が消えた状態](before-tile.png) | ![タイルと編集画面](after-tile.png) |
| 切替前 | 盤面なし。`Rendered fewer hooks than expected` | 盤面あり、例外なし。画像は４か所に表示 |

[変更前のログと画像ハッシュ](before-tile.json) · [変更後](after-tile.json) · [撮影スクリプト](tiles.mjs)

変更前後のコードを別々の作業ディレクトリで `npm run dev -- --host 127.0.0.1 --port 5050`（変更後は5051）で起動します。比較画像のある版で `node docs/qa/eslint/background-hooks/tiles.mjs 5050 before .work/tiles` と `node docs/qa/eslint/background-hooks/tiles.mjs 5051 after .work/tiles` を実行します。

## 確認した動作とテスト

- `npm run test:run -- src/test/backgroundImageLayer.test.tsx src/test/boardRotation.test.ts src/test/canvasViewport.test.ts` は5件通過しました。
- `npm run typecheck` と変更ファイルの `eslint --max-warnings=0` が通りました。
- 通常表示からタイルに変えると編集画面が消えていた状態を再現し、変更後にタイル、通常表示、画像の削除を続けて試しました。遅い読み込みが後から完了しても新しい画像の寸法を保持するテストも追加しました。

## 画像を再取得する

リポジトリのルートで修正後の版を使用します。[共通の比較スクリプト](https://github.com/logicpuzzle-app/puzzle-kit/blob/63e6500367d60b628ace8743d6ec069a0147bac5/scripts/qa-eslint.mjs) は #187 で追加しました。

```sh
npm ci
npx playwright install chromium
mkdir -p .work
git show 63e6500367d60b628ace8743d6ec069a0147bac5:scripts/qa-eslint.mjs > .work/qa-eslint.mjs
node .work/qa-eslint.mjs 5f2be37daa55ef469d09b8cdaaf42b349fea4a09 60eb714c9951d8786a9e0bb08bf6da477f677349 189 .work/qa-189
```

[診断結果と各画像の SHA-256](evidence.json)
