import { checkFixture, errors, ids } from './validation.mjs'
import { showTable } from './result-table.mjs'

export const before = [[],[],[]]
export const after = [["a|b"],["a|b"],[]]
export const viewport = {"width":1056,"height":454}

export async function run(page) {
  const answer = { lines: [[0, 1], [1, 3], [3, 2], [2, 0]] }
  const pearl = (symbol, checks) => checkFixture(page, { hints: { symbols: [[0, symbol]] }, answer, checks })
  const white = await pearl('circle', ['checkWhitePearlStraight', 'checkLineOneLoop'])
  const black = await pearl('circle-filled', ['checkBlackPearlExtend'])
  const values = [errors(white, 'checkWhitePearlStraight'), errors(black, 'checkBlackPearlExtend'),
    errors(white, 'checkLineOneLoop')]
  await showTable(page, 'ましゅの判定  ·  左上に丸を置いた 2 × 2 の一周',
    'runDataDrivenValidation', ['条件', '照合する規則', '違反したマスの ID'], [
      ['左上に白丸', '白丸では直進する', ids(values[0])],
      ['左上に黒丸', '黒丸を曲がった隣で直進する', ids(values[1])],
      ['線のつながり', '全体で輪がひとつになる', ids(values[2])],
    ])
  return values
}
