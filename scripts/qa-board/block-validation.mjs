import { checkFixture, errors, ids } from './validation.mjs'
import { showTable } from './result-table.mjs'

export const before = [[],[],[]]
export const after = [["a|b","cell-0-0","A"],["a"],[]]
export const viewport = {"width":1056,"height":454}

export async function run(page) {
  const options = { hints: { numbers: [[0, '3']] }, answer: { surfaces: [0, 1, 2] },
    checks: ['checkShadeRect', 'checkUnshadeNotRect', 'checkNumberSize'] }
  const result = await checkFixture(page, options)
  const values = options.checks.map(key => errors(result, key))
  await showTable(page, 'チョコバナナ  ·  右下だけが白い 2 × 2 の盤面',
    'runDataDrivenValidation', ['対象', '照合する規則', '違反したマスの ID'], [
      ['黒い L 字形', '黒の塊は長方形', ids(values[0])],
      ['右下の白マス', '白の塊は長方形を避ける', ids(values[1])],
      ['黒マスの数字 3', '塊の大きさが 3', ids(values[2])],
    ])
  return values
}
