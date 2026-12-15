import { showTable } from './result-table.mjs'

export const before = [true, true, true, true]
export const after = [true, false, false, false]
export const viewport = { width: 1080, height: 448 }

export async function run(page) {
  const cases = [
    ['実在する上辺', 'a|b', 'c', true],
    ['存在しない頂点', 'v-abc', 'v-def', true],
    ['座標のように見える未登録の頂点', 'vertex-0-0', 'vertex-0-1', true],
    ['盤面の指定なし', 'a|b', 'c', false],
  ]
  const results = await page.evaluate(async rows => {
    const { areVerticesOrthogonallyAdjacent } = await import('/src/utils/lineUtils.ts')
    const file = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.text())
    if (!window.qaStore.getState().importPuzzle(file)) throw Error('Unable to import')
    const board = window.qaStore.getState()
    return rows.map(([, a, b, scoped]) => areVerticesOrthogonallyAdjacent(a, b, scoped ? board : undefined))
  }, cases)
  await showTable(page, '頂点の隣接判定', 'areVerticesOrthogonallyAdjacent',
    ['入力条件', '頂点 A', '頂点 B', '隣接するか'], cases.map((row, i) => [...row.slice(0, 3), results[i]]))
  return results
}
