import { checkFixture, errors, ids } from './validation.mjs'
import { showTable } from './result-table.mjs'

export const before = [[],["a|b"],["cell-0-0"]]
export const after = [["a|b","cell-0-0"],[],[]]
export const viewport = {"width":1056,"height":454}

export async function run(page) {
  const options = { rooms: true, hints: { numbers: [[0, '2']] }, answer: { surfaces: [0, 1] },
    checks: ['checkAdjacentShadeCell', 'checkSingleShadeCell', 'checkShadeCellCount'] }
  const result = await checkFixture(page, options)
  const values = options.checks.map(key => errors(result, key))
  await showTable(page, '上段の 2 マスが黒い 2 × 2 の部屋',
    'runDataDrivenValidation', ['判定', '照合する規則', '違反したマスの ID'], [
      ['へやわけ', '黒マスが辺で接しない', ids(values[0])],
      ['のりのり', '黒マスが孤立しない', ids(values[1])],
      ['部屋の数字 2', '黒マスが 2 個ある', ids(values[2])],
    ])
  return values
}
