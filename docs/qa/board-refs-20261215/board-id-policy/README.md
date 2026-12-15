# 盤面 ID を位置として扱わない規約と回帰テストを追加する

[Issue #131](https://github.com/logicpuzzle-app/puzzle-kit/issues/131) · 静的検査用の画面 · Chrome 159.0.8154.59 · 980 × 1008

点検開始時の develop と一連の修正を含む版で、制約判定5ファイルを含む同じ14ファイルを Vite から読み込み、同じ関数で調べます。数値は ID の組み立て・分解・数値化などのパターンに一致した行数です。個別の動作は[移行記録](../../../board-id-migration.md)の各 QA で確認できます。

| 修正前 | 修正後 |
| --- | --- |
| 抜粋した14ファイルで計189行が一致します。 | 同じ14ファイルで0行です。制約判定を含むアプリ全体にも検査を適用しました。 |
| ![修正前](before.png) | ![修正後](after.png) |

## 再現方法

1. [記録したコミット](evidence.json) の before と after を別の作業ディレクトリに展開し、それぞれで `npm ci` を実行します。
2. 両方で `npm run dev -- --config vite.qa.config.ts --host 127.0.0.1 --port 5042 --strictPort` を起動します。after 側はポートを 5043 にします。
3. 撮影スクリプトを含むこの版から `node scripts/qa-board/capture.mjs board-id-policy f0c0286696974dd9408aa778b4bf5a7bb95a736b 32fbe7d605eaacce312f084c6e34e5f27406a393` を実行します。
4. `npm run test:run -- src/test/boardReferencePolicy.test.ts src/test/lineUtils.test.ts src/test/adjacencyOverlay.test.tsx src/test/constraintSets.test.ts src/test/ruleVariants.test.ts` の40件と `npm run build:lib && npm run typecheck` が通りました。

[撮影時の観測値と画像の SHA-256](evidence.json) · [比較用の操作](../../../../scripts/qa-board/board-id-policy.mjs)
