import { risks } from '../../src/test/boardReferenceRules.ts'
import { showTable } from './result-table.mjs'

export const before = [48, 44, 18, 13, 9, 8, 6, 2, 1, 8, 6, 10, 8, 8]
export const after = Array(before.length).fill(0)
export const viewport = { width: 980, height: 1008 }

export async function run(page) {
  const files = ['utils/pzprv3Parser.ts', 'utils/penpaCompat.ts', 'solver/solver.worker.ts',
    'solver/cspuz.worker.ts', 'npgen/puzzleAdapter.ts', 'hooks/useGridPointUtils.ts',
    'components/canvas/TrialStackLayer.tsx', 'utils/lineUtils.ts', 'utils/topology/resize.ts',
    'constraints/validators/core.ts', 'constraints/validators/akari.ts', 'constraints/validators/yajilin.ts',
    'constraints/validators/heyawake.ts', 'constraints/validators/tapa.ts']
  const sources = await page.evaluate(files => Promise.all(files.map(async file => {
    const source = (await import('/src/' + file + '?raw')).default
    if (!source) throw Error('No source for ' + file)
    return source
  })), files)
  const hits = sources.map(source => risks(source).length)
  await showTable(page, '盤面 ID の静的検査', 'boardReferenceRules.ts',
    ['検査したファイル（抜粋）', '要確認の行数'], files.map((file, i) => [file, hits[i]]))
  return hits
}
