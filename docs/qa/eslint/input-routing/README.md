# 入力先と選択・パンの状態を盤面の切り替えに追従させる

[Issue #201](https://github.com/logicpuzzle-app/puzzle-kit/issues/201) · `feature/lint-input-routing`

入力に使う盤面、レイヤー、ツールや参照モードが変わった時点でドラッグと選択操作を取り消します。描画が作った履歴グループだけを閉じます。盤面の変形操作はドラッグ中に形状が変わっても継続できます。

ポインターと一時的な選択の有効期間は操作開始時の盤面、モード、レイヤー内です。別の文書や参照モードに移った後で前の要素を再解釈しません。履歴のグループ識別子は同一性の確認だけに使用します。

## 静的検査の結果

変更した JavaScript・TypeScript ファイルを同じ ESLint で検査し、結果をブラウザで撮影しました。両方の版に存在するファイル、新規追加または分割したファイルをそれぞれの版で検査します。対象の指摘が統合前の一覧と、ファイル・行・列・ルール・重要度で一致することを確認しました。

| 修正前 · `5f2be37d` | 修正後 · `37bb8f35` |
| --- | --- |
| エラー12件、警告5件 | エラー0件、警告0件 |
| ![修正前](before.png) | ![修正後](after.png) |

### 編集画面の比較

マスターで範囲選択をドラッグ中に、問題から解答、問題の順に同じイベント内でレイヤーを切り替えます。マウスを離す前に、変更前は矩形が残り、変更後は消えます。

| 修正前 | 修正後 |
| --- | --- |
| ![変更前の操作](before-gesture.png) | ![変更後の操作](after-gesture.png) |

[変更前の記録](before-gesture.json) · [変更後の記録](after-gesture.json) · [操作スクリプト](gesture.mjs)

両版を別の作業ディレクトリで `npm run dev -- --host 127.0.0.1 --port 5050`（変更後は5051）で起動します。画像を含む版で `node docs/qa/eslint/input-routing/gesture.mjs 5050 before .work/gesture` と `node docs/qa/eslint/input-routing/gesture.mjs 5051 after .work/gesture` を実行します。

## 確認した動作とテスト

- `npm run test:run -- src/test/{interactionScope,directionalInputIdentity,canvasInteractionRegression,annotationSelection,pinchAnchorRegression,touchInteractionRegression,multitouchGridRegression,specialTouchRegression,referenceMode}.test.tsx src/test/{interactionStateMachine,inputStrategies,mouseDownStrategies,sculptIdentity,legacySculptIdentity}.test.ts` は156件通過しました。
- `npm run typecheck` と変更ファイルの `eslint --max-warnings=0` が通りました。
- `node_modules/.bin/tsc --strict --target ES2022 --moduleResolution Bundler --module ESNext --jsx react-jsx --types vite/client,@testing-library/jest-dom --noEmit --skipLibCheck src/test/interactionScope.test.tsx` を確認しました。
- 新規7件は修正前に全件失敗し、修正後は全件通過しました。Chromium と WebKit で `QA_INCLUDE_PRODUCTION_TESTS=1 QA_EXTERNAL_BASE_URL=http://127.0.0.1:5051 node_modules/.bin/playwright test e2e/{annotation-selection,grid-sculpt,gestures.chromium-touch,multitouch-grid.chromium-touch,pinch-anchor.chromium-touch,special-touch.chromium-touch,vertex-surfaces}.spec.ts` を実行し、選択・ピンチ・複数指・盤面変形・特殊線・頂点塗りの26件が通りました。

## 画像を再取得する

リポジトリのルートで修正後の版を使用します。[共通の比較スクリプト](https://github.com/logicpuzzle-app/puzzle-kit/blob/63e6500367d60b628ace8743d6ec069a0147bac5/scripts/qa-eslint.mjs) は #187 で追加しました。

```sh
npm ci
npx playwright install chromium
mkdir -p .work
git show 63e6500367d60b628ace8743d6ec069a0147bac5:scripts/qa-eslint.mjs > .work/qa-eslint.mjs
node .work/qa-eslint.mjs 5f2be37daa55ef469d09b8cdaaf42b349fea4a09 37bb8f35f7131cfe67dd6534e8995fd15028e3e4 201 .work/qa-201
```

[診断結果と各画像の SHA-256](evidence.json)
