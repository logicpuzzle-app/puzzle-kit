# 盤面IDの移行記録

[盤面IDの契約](board-id-contract.md)を作問・解答・解析・入出力の共通規則とする。
最初の調査は 2026-09-16 の develop `2396c889` を基準に行った。
以下には調査時の背景とその後の移行記録が含まれる。

## 2026-12-15 の参照方法の変更

[盤面の参照に関する点検](https://github.com/logicpuzzle-app/puzzle-kit/issues/131)では、
2026-12-15 の develop `f0c0286` を基準に、同じ文字列をセル・辺・頂点が共有する盤面、
座標に見える任意のキー、部分一致するキー、余白や分割のある盤面を使って確認した。

| 処理 | 参照方法 | 具体例 |
| --- | --- | --- |
| 編集と移行 | 注記と参照先を分け、同じ種類の対応表で移行する。移行できないときは編集前の状態を保持する | [移行](qa/board-refs-20261215/remap-cells/README.md)・[形状変更](qa/board-refs-20261215/preserve-resize/README.md) |
| 解と試行 | 解析に使った盤面と問題を照合し、対象の種類ごとに端点を解決する | [解の表示](qa/board-refs-20261215/solver-projection/README.md)・[問題の切り替え](qa/board-refs-20261215/solver-lifetime/README.md) |
| 盤面の検索 | インデックスに複数の候補があれば単一の対象として返さない。隣接は実際の接続で確認する | [分割セル](qa/board-refs-20261215/ambiguous-queries/README.md)・[頂点](qa/board-refs-20261215/vertex-adjacency/README.md) |
| 互換処理 | 外部形式の番号に対して変換時の盤面で対応表を作る。旧形式の判断を読み込み境界に集める | [旧ファイル](qa/board-refs-20261215/document-scope/README.md)・[Penpa](qa/board-refs-20261215/penpa-points/README.md) |

公開している旧形式の補助関数には互換利用者があり得る。
新しい処理では `gridReferences`、`lineReferences`、`topology/queries` を使う。
`parseLineId` は復号可能な組だけを受け入れ、曖昧なハイフン区切りを拒否する。
`areVerticesOrthogonallyAdjacent` は盤面を渡さなければ隣接と判定しない。
`remapPuzzleElements` の削除判定は注記が参照するセルの完全一致で行う。

回帰テストは `npm run test:run -- src/test/boardReferencePolicy.test.ts` で実行する。
静的な検査はエディタ、プレイヤー、制約判定、ソルバー、入出力の各処理が対象。
スクリプトだけでは文字列の由来や盤面の寿命を判断できないため、種類・位置・保存・復元の動作テストも行う。

### 再現条件と修正前後の画面

次の各記録には比較元、同じ操作での観測結果、再現手順、テスト、画像のハッシュを残した。
画面に直接表れない処理は盤面のデータや API の結果を検証用の画面に表示している。

| Issue | PR | ブランチ | 修正内容と検証記録 |
| --- | --- | --- | --- |
| [#132](https://github.com/logicpuzzle-app/puzzle-kit/issues/132) | [#153](https://github.com/logicpuzzle-app/puzzle-kit/pull/153) | `feature/remap-cells` | [セル移行時に注記の参照先を正確に引き継ぐ](qa/board-refs-20261215/remap-cells/README.md) |
| [#133](https://github.com/logicpuzzle-app/puzzle-kit/issues/133) | [#155](https://github.com/logicpuzzle-app/puzzle-kit/pull/155) | `feature/preserve-resize` | [移せない注記があるときに元の盤面と履歴を保持する](qa/board-refs-20261215/preserve-resize/README.md) |
| [#134](https://github.com/logicpuzzle-app/puzzle-kit/issues/134) | [#156](https://github.com/logicpuzzle-app/puzzle-kit/pull/156) | `feature/solver-projection` | [ソルバーの線を盤面の頂点と辺に合わせて表示する](qa/board-refs-20261215/solver-projection/README.md) |
| [#135](https://github.com/logicpuzzle-app/puzzle-kit/issues/135) | [#165](https://github.com/logicpuzzle-app/puzzle-kit/pull/165) | `feature/trial-projection` | [試行時に二重線と壁を正しい端点に描く](qa/board-refs-20261215/trial-projection/README.md) |
| [#136](https://github.com/logicpuzzle-app/puzzle-kit/issues/136) | [#167](https://github.com/logicpuzzle-app/puzzle-kit/pull/167) | `feature/cage-projection` | [セルの実際の境界に沿ってケージを描く](qa/board-refs-20261215/cage-projection/README.md) |
| [#137](https://github.com/logicpuzzle-app/puzzle-kit/issues/137) | [#180](https://github.com/logicpuzzle-app/puzzle-kit/pull/180) | `feature/cell-paths` | [途中のセルが見つからない経路をつなげずに扱う](qa/board-refs-20261215/cell-paths/README.md) |
| [#138](https://github.com/logicpuzzle-app/puzzle-kit/issues/138) | [#168](https://github.com/logicpuzzle-app/puzzle-kit/pull/168) | `feature/area-masks` | [解答範囲の外側を実際のセルの形に沿ってマスクする](qa/board-refs-20261215/area-masks/README.md) |
| [#139](https://github.com/logicpuzzle-app/puzzle-kit/issues/139) | [#181](https://github.com/logicpuzzle-app/puzzle-kit/pull/181) | `feature/line-list` | [線の一覧で頂点とセルの座標を区別する](qa/board-refs-20261215/line-list/README.md) |
| [#140](https://github.com/logicpuzzle-app/puzzle-kit/issues/140) | [#169](https://github.com/logicpuzzle-app/puzzle-kit/pull/169) | `feature/grid-hit` | [余白付き盤面で端の頂点まで入力できるようにする](qa/board-refs-20261215/grid-hit/README.md) |
| [#141](https://github.com/logicpuzzle-app/puzzle-kit/issues/141) | [#170](https://github.com/logicpuzzle-app/puzzle-kit/pull/170) | `feature/npgen-input` | [ナンプレの生成結果を読み込み先のセルと境界に対応させる](qa/board-refs-20261215/npgen-input/README.md) |
| [#142](https://github.com/logicpuzzle-app/puzzle-kit/issues/142) | [#171](https://github.com/logicpuzzle-app/puzzle-kit/pull/171) | `feature/line-records` | [区切り文字を含む端点でも2本の線を区別する](qa/board-refs-20261215/line-records/README.md) |
| [#143](https://github.com/logicpuzzle-app/puzzle-kit/issues/143) | [#163](https://github.com/logicpuzzle-app/puzzle-kit/pull/163) | `feature/document-scope` | [旧形式のファイルを直前の盤面設定から独立して開く](qa/board-refs-20261215/document-scope/README.md) |
| [#144](https://github.com/logicpuzzle-app/puzzle-kit/issues/144) | [#164](https://github.com/logicpuzzle-app/puzzle-kit/pull/164) | `feature/solver-lifetime` | [問題を切り替えたら前の解析結果と進行中の要求を破棄する](qa/board-refs-20261215/solver-lifetime/README.md) |
| [#145](https://github.com/logicpuzzle-app/puzzle-kit/issues/145) | [#179](https://github.com/logicpuzzle-app/puzzle-kit/pull/179) | `feature/pzpr-references` | [pzprv3 の縦横の×印をマス間の辺に表示する](qa/board-refs-20261215/pzpr-references/README.md) |
| [#146](https://github.com/logicpuzzle-app/puzzle-kit/issues/146) | [#182](https://github.com/logicpuzzle-app/puzzle-kit/pull/182) | `feature/puzzlink-width` | [puzz.link の数字を入力データの列数で折り返す](qa/board-refs-20261215/puzzlink-width/README.md) |
| [#147](https://github.com/logicpuzzle-app/puzzle-kit/issues/147) | [#183](https://github.com/logicpuzzle-app/puzzle-kit/pull/183) | `feature/penpa-points` | [Penpa の点番号を生成時のセルと頂点に対応付ける](qa/board-refs-20261215/penpa-points/README.md) |
| [#148](https://github.com/logicpuzzle-app/puzzle-kit/issues/148) | [#184](https://github.com/logicpuzzle-app/puzzle-kit/pull/184) | `feature/board-export` | [書き出し時に余白を除いた部屋境界の位置を保つ](qa/board-refs-20261215/board-export/README.md) |
| [#149](https://github.com/logicpuzzle-app/puzzle-kit/issues/149) | [#185](https://github.com/logicpuzzle-app/puzzle-kit/pull/185) | `feature/worker-slots` | [ソルバーの解を余白の内側の正しい辺に戻す](qa/board-refs-20261215/worker-slots/README.md) |
| [#150](https://github.com/logicpuzzle-app/puzzle-kit/issues/150) | [#166](https://github.com/logicpuzzle-app/puzzle-kit/pull/166) | `feature/shading-scope` | [塗りの制約を実際のセルと接続先に限定する](qa/board-refs-20261215/shading-scope/README.md) |
| [#151](https://github.com/logicpuzzle-app/puzzle-kit/issues/151) | [#172](https://github.com/logicpuzzle-app/puzzle-kit/pull/172) | `feature/ambiguous-queries` | [同じ行列に複数の要素があるときは対象を一意に決めない](qa/board-refs-20261215/ambiguous-queries/README.md) |
| [#152](https://github.com/logicpuzzle-app/puzzle-kit/issues/152) | [#173](https://github.com/logicpuzzle-app/puzzle-kit/pull/173) | `feature/vertex-adjacency` | [盤面上に実在する辺だけで頂点の隣接を判定する](qa/board-refs-20261215/vertex-adjacency/README.md) |
| [#154](https://github.com/logicpuzzle-app/puzzle-kit/issues/154) | [#174](https://github.com/logicpuzzle-app/puzzle-kit/pull/174) | `feature/adjacency-overlay` | [隣接表示で区切り文字を含むセルの組を区別する](qa/board-refs-20261215/adjacency-overlay/README.md) |
| [#157](https://github.com/logicpuzzle-app/puzzle-kit/issues/157) | [#162](https://github.com/logicpuzzle-app/puzzle-kit/pull/162) | `feature/loop-validation` | [白丸と黒丸の曲がり方を盤面上の線で判定する](qa/board-refs-20261215/loop-validation/README.md) |
| [#158](https://github.com/logicpuzzle-app/puzzle-kit/issues/158) | [#175](https://github.com/logicpuzzle-app/puzzle-kit/pull/175) | `feature/akari-light` | [照明の範囲と判定を同じ盤面に合わせる](qa/board-refs-20261215/akari-light/README.md) |
| [#159](https://github.com/logicpuzzle-app/puzzle-kit/issues/159) | [#176](https://github.com/logicpuzzle-app/puzzle-kit/pull/176) | `feature/arrow-highlight` | [矢印の達成表示と判定で同じ黒マスを数える](qa/board-refs-20261215/arrow-highlight/README.md) |
| [#160](https://github.com/logicpuzzle-app/puzzle-kit/issues/160) | [#177](https://github.com/logicpuzzle-app/puzzle-kit/pull/177) | `feature/room-validation` | [部屋内の個数と隣接を実際のマスで判定する](qa/board-refs-20261215/room-validation/README.md) |
| [#161](https://github.com/logicpuzzle-app/puzzle-kit/issues/161) | [#178](https://github.com/logicpuzzle-app/puzzle-kit/pull/178) | `feature/block-validation` | [黒と白の塊を実際の隣接から調べる](qa/board-refs-20261215/block-validation/README.md) |

### 制約と盤面の対応

線の端点、ヒントの向き、壁の位置、部屋や同色のカタマリを現在の盤面で確認する。
表示と正誤判定に同じ接続情報を使う。セルの行列が重なる場合は実際の対象を特定できる情報を使う。
[ルールデータベース](rule-kit.md)（[PR #186](https://github.com/logicpuzzle-app/puzzle-kit/pull/186)、[画面比較](qa/rule-kit-20261215/README.md)）で定義を差し替える場合も、解答の層から盤面上の対象への対応は盤面ごとに作り直す。
解析中に問題を変更したら結果を破棄する。別のファイルが同一のルールを含んでいても盤面や下書きを引き継がない。

#### 六角形と多角形の入力・解答

表示する面と格納用のセルは、[面の定義](../src/constraints/helpers/faceMesh.ts)と現在の盤面の対応表で結び付ける。面が占める行列を盤面に問い合わせ、同じセルを一意に引けることを確かめる。欠落、重複、除外セルがあれば入力先を作らない。セルと頂点のIDが一致する場合も、セルの辞書だけで解決する。

六角形の拡大時は中心を保ち、各方向に新しい位置を追加する。[多角形](../src/constraints/helpers/polygonBoards.ts)では同じ形式で頂点列が一致する面を対応させる。立方体では空間上の位置も照合する。分割・結合で外形が変わった面に以前のヒントを移さない。取り消しで元の面とヒントを復元する。

配布例題は、形式とサイズに加えて多角形の頂点列、隣接、固定の描画を照合する。[解答の変換](../src/rule-kit/shadeOrder.ts)は、対象の盤面で有効な格納位置と外部の面番号の対応を処理ごとに作る。解答の長さが異なる場合や、格納用の余白に黒マスが入った場合は変換を中止する。保存・再読込ではルールと盤面から対応を作り直す。

回帰試験は[六角形の参照と解析中の変更](../src/test/ruleHexRings.test.ts)、[外形が変わる面と履歴](../src/test/ruleOutlinedCells.test.ts)、[ひし形の拡大・縮小と同名の頂点](../src/test/ruleRhombusCycle.test.ts)を参照。

#### 部屋の境界と数字

六角形の部屋境界は、現在の参照モードで解決した隣接2セルの組として保存する。両端の種類は `cell` に固定し、四角形の格子上で斜めになる組にも辺IDを割り当てない。線のIDは編集履歴の注記だけを示す。配布例題では5×5の格納領域のうち19セルが有効で、外部の42本の共有辺は有効セルの位置関係から操作ごとに対応させる。残り6セルへの入力を受け付けない。

この形式には、端点の種類を省略した旧版はない。ファイルの読込・判定・解析の際は、従来の線の変換処理に入る前に端点の種類と隣接を検査する。未解決のセル、重複した境界、別の形状の作業領域は拒否する。取り消しとやり直しでは元の線を復元し、編集前に開始した解析の結果は適用しない。

クロットと黒どこの組み合わせでは、中央の丸数字と右上の見通しの数字が同じセルを指せる。右上の数字の `sightOrder` は配布形式の並び順だけを保持する。現在のセルは各数字の `cellId` から引く。参照先が見つからない場合、順序が重複する場合、同じセルに右上のヒントが複数ある場合は[入力の検査](../src/rule-kit/boardInput.ts)で中止する。[位置を変えたセルや同名の頂点の試験](../src/test/ruleSightClues.test.ts)で対応を確かめる。

[静的検査の比較](qa/board-refs-20261215/board-id-policy/README.md)では14ファイルを抜粋した。
回帰テストはアプリ本体の全ソースからテストと旧形式の補助関数４ファイルを除いて走らせる。
生成処理は新規 ID の割り当てのみ別扱いとし、既存の ID から位置を取り出す処理は同じ基準で調べる。
字句による検査は別名、複数行の式や間接参照を網羅しない。

## 既存形式と形状編集の移行記録

[ネイティブ形式1.2](board-topology-format.md)で使用中の盤面の保存と復元を追加した。
[セル除外・解除](board-cell-exclusion.md)は、保持した盤面を投影する方式へ変更し、
存続IDと非表示要素を保存・履歴でも保持する。
[セルサイズ・外側余白](board-layout-identity.md)の変更も現在の盤面の座標変換へ移行した。
[正方格子の行列・周囲セル編集](board-extent-identity.md)は存続IDを引き継ぐ方式へ移行。
[接続を変えない表示変形](board-preset-identity.md)も、元座標を保存して実際のグラフへ適用する。
[六角格子も共通の編集器](hex-extent-identity.md)へ移行し、元座標を持つ正方・六角の表示変形中も存続IDを保持する。
[三角格子のTopology行列編集](triangle-extent-identity.md)も同じ編集器へ移行し、奇数個の上・左追加で向きと存続IDを保持する。[従来Gridの列単位](legacy-triangle-identity.md)も明示して右側の参照を補完し、モード切替でもセル数を保つ。未知の旧形状とGrid描画の統一は残る。
[新規の結合・解除](board-merge-identity.md)は結合前の実グラフを保持する方式へ移行。
[既知の旧結合ファイル](legacy-merge-identity.md)も実際のIDと境界を保持して移行する。
[結合後の正方・六角格子の行列変更](merged-extent-identity.md)も、元セルの編集と結合の再投影へ移行した。
[境界頂点間の分割・復元](board-split-identity.md)と新規の結合／分割の混合操作も、元グラフと明示的な操作列を保持する方式へ移行した。選択と通常の数字入力も実際のセルIDを保持する。
他の格子・独自形状の行列変更、除外等を伴う旧結合の読込、除外・彫刻を伴う旧分割、分割端点を失う縮小、彫刻等の再生成は未移行。
[既知の旧分割](legacy-split-identity.md)は、保存済みの全グラフを照合して復元用の元グラフ・境界情報を補完する方式へ移行した。
公開の低水準resize APIも正方格子では同じ編集器を使う。適用条件と未対応範囲はリンク先に記す。

## 最優先: 永続化と再生成を一つの変更として扱う

- [builder](../src/utils/topology/builder.ts) の `buildTopologyFromCells` は、
  走査順で頂点・辺に連番を振る。除外や列数の変更で番号と位置の対応が変わり得る。
- [resize](../src/utils/topology/resize.ts) の `resizeTopology` は盤面を生成し直し、
  現状の対応表はセルの同じID同士だけ。頂点・辺の同一性は保証していない。
- [除外等の編集](../src/store/slices/grid/cellOperations.ts) もトポロジを再生成する。
- [ネイティブ入出力](../src/store/slices/puzzleIOSlice.ts) はトポロジ本体を保存せず、
  Grid設定とプリセットから再生成する。線には個別の辺ID変換処理があるが、
  すべての参照に対する永続化の保証にはならない。
- [serializeTopology / deserializeTopology](../src/utils/serialization.ts) はMapのキーを
  保持する。しかし[設定の復元](../src/hooks/useStoragePersistence.ts)は保存済みトポロジ本体を
  適用せず設定から再生成するため、この関数の存在だけで保存の問題が解決済みとはいえない。

**対応方針:** 採番方式だけを変えない。ネイティブ形式にID・参照関係を保持する表現を
導入し、形式バージョンと旧データの移行を決める。同時に編集操作で存続要素のIDを
引き継ぐ。初期の採番文字列自体は変更を必須としない。
除外、余白・列の増減、結合・分割、保存・復元、履歴での参照を検証してから切り替える。
行列番号・浮動小数点位置・配列順を恒久キーにする方法では解決しない。

採番器の [idGenerator](../src/utils/idGenerator.ts) が自身の形式を読んで衝突を避ける処理と、
外部形式固有のポイント番号を読むインポーターは、一律削除の対象ではない。
局所的な座標キーのsplitも、それが永続IDの解析でなければこの禁止に含まれない。

## 参照モード切替の移行

`gridSlice.setUseTopology` はモードの変更と、必要に応じたトポロジ生成だけを行い、
既存データの参照変換・モードを含むUndo／Redoを行っていなかった。
Gridで作った頂点線がTopologyへの切替で未解決となることを、
実ストアと描画用resolverで確認し、開発ハーネスによる画面操作でも再現する。

移行は[参照モード切替の契約](board-id-contract.md#参照モードの切替はデータ移行として扱う)に従う。
[実装した移行](reference-mode-identity.md)では数字・塗り・記号・部屋・試行・設定等を一体で変換する。
Gridモードでも保持したトポロジを参照する頂点塗りは、Grid形式のIDへ変換しない。
変換元の形式が曖昧なデータや対応不能な形状では、推測で成功させない。

## #29 頂点塗りへの適用

[キーボード記号入力・削除](keyboard-symbol-identity.md)もセル種別を明示する。
同名IDの頂点記号の誤削除と、種類を欠いたテキスト入力が描画されない問題を修正する。
汎用選択・要素のコピー／貼付の対応完了を意味しない。

頂点塗りも盤面の頂点を参照するため、共通のID契約に従う。
セルの何番目の角かを記録する補助情報は移行の手がかりにはなるが、
結合・分割や境界配列の並び替えをまたぐ恒久的な頂点IDの代わりにはしない。
再生成後に古い `vertexId` が別の位置を指す状態を、描画時の補正だけで正常扱いしない。
共通の同一性保持と参照の移行を優先し、その上で新機能を仕上げる。

## 完了条件

優先順は「保存・編集で別要素へ移る可能性」「入力・判定の誤解釈」
「互換APIの縮小」とする。機能ごとのPRで現実の症状と回帰防止の確認を示す。
この文書を追加しただけでは上記の移行は完了しない。
現時点で専用のlint/CIによるID解析禁止は未導入であり、開発ルールに基づきレビューする。

## 方向入力の移行

方向数字のフリックをマウス・タッチ共通のセルID参照へ移行した。
行列のないセル、重複した行列情報でも入力先を保持し、盤面・レイヤー・構造の変更で保留入力を解除する。
[方向入力の仕様と検証範囲](directional-input-identity.md)を参照。制約線・塗りのクリック完了判定も実セルID同士で比較する。

## 除外を伴う旧構造編集の移行

[除外・旧結合・旧分割の移行](legacy-excluded-edits-identity.md)では、保存された可視グラフを保持したまま
元グラフと操作を復元する。分割端点は除外前後で明示的に対応させ、同じ採番文字列を使い回さない。
除外後の実際の構成員と境界を保存し、空グループで後続IDを詰め直さない。
同じ位置の元の内部辺と新しい分割線も別IDにする。検証できた非連結・反復境界や盤外属性も復元し、元経路が不明な形状・彫刻は同文書に記録する。

全グループが除外で消滅した既知の旧盤面でも、グラフと正規化済み設定を一体で復元する。
公開ファイル読込・ストア読込・設定復元は同じ結果を適用し、空の旧結合設定で次の編集を妨げない。
未検証の盤面では構造設定を推測で消去しない。

旧除外元グラフに構造編集の元情報がない場合も、元設定と全グラフを照合して移行する。
元グラフと現在の除外を区別し、移行後の可視グラフを再検証する。由来不明の元グラフは推測しない。

## ぬりみさき判定の移行

[実セル参照と参照モードを使う判定](nurimisaki-validation-identity.md)へ移行した。
検証不能を共通runnerで区別し、入力先の欠損を正解へ置き換えない。
MasterのFile Open/Save・共有・自動保存は[設定保存の共通契約](constraint-settings-persistence.md)へ移行した。盤面ID・参照を変更せず、ジャンルと検査設定を一緒に復元する。

## 注記選択の移行

Masterの[注記選択](annotation-selection.md)は盤面・レイヤー・レコード種類・IDを保持する。
頂点塗りをセル番号へ置き換えず、同名の別種類レコードを個別に削除し、一つのUndoで戻す。
既存の特殊図形向け文字列選択APIと混同しない。コピー／貼付、線・特殊図形への拡張は後続作業。

## 新規の彫刻操作の移行

[Build／Cut](sculpt-identity.md)も保持した元グラフと種類付き操作列へ移行する。
任意IDの形状判定、存続する辺ID、完全な境界・隣接情報、削除した注記と試行・履歴を一体で扱う。
元形状を持たない旧彫刻の移行と、彫刻済みIsometric盤面の行列・高さ・面変更は後続作業。

## 旧彫刻の復元

[旧彫刻ファイルの移行](legacy-sculpt-identity.md)では、実際の旧writerの全出力と一致する
スナップショットだけを修復し、IDを保持した整合グラフと操作列を補う。設定だけの旧Cutも再生する。
未知のスナップショットの推測修復や、Isometricの行列・高さ・面変更の完了を意味しない。

## Isometricの通常盤面のサイズ編集

[面構成を固定した行・列・高さ編集](isometric-extent-identity.md)は、検証した面内対応と存続セルの角の対応でIDを保持する。面情報のない旧グラフも全体を照合し、未知の形状は再生成せず拒否する。面切替・結合・分割・彫刻済み盤面のサイズ変更は未対応。

## Isometricの面・内外表示切替

[通常盤面の面表示・内外切替](isometric-faces-identity.md)は、非表示面を保持した元グラフと明示的な面の対応へ移行した。非表示中の保存・サイズ変更・表示変形でもIDを保持し、内外切替で分離・統合される頂点は注記とともにUndoで戻す。編集済みIsometricと曖昧な複数水平面の移行は継続対象。

## 編集済みIsometricの行列・面編集

[結合・分割・彫刻済み盤面](isometric-edited-identity.md)も、元グラフを面ごとに編集し、保存した操作列を再適用する方式へ移行した。
分割端点の面内対応、分離した結合セルの新ID、支点を失った彫刻と依存操作の取消、複数面セルの非表示と注記保持を扱う。
未知の旧編集形状・追加の旧境界プリミティブ・新交点を必要とする分割の縮小・旧Grid全参照の移行は継続対象。
