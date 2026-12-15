import { checkFixture, errors } from './validation.mjs'
async function showAnswer(page) {
  await page.evaluate(async () => {
    const entry = performance.getEntriesByType('resource')
      .find(r => new URL(r.name).pathname === '/src/store/puzzleStore.ts')
    const store = (await import(entry.name)).usePuzzleStore
    const input = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.json())
    input.grid.gridStyle = 'normal'
    input.grid.frameStyle = 'thick'
    input.state.problem.numbers = {}
    input.state.answer = {}
    delete input.constraintSettings
    if (!store.getState().importPuzzle(JSON.stringify(input))) throw Error('Import failed')
    const { puzzle } = store.getState()
    const problem = { ...puzzle.problem }
    const answer = { ...puzzle.answer }
    answer.symbols = Object.fromEntries(['a|b', 'a'].map((cellId, i) => {
      const id = 'lamp' + i
      return [id, { id, cellId, pointType: 'cell', symbolType: 'circle', size: 'large',
        color: '#000000', rotation: 0, layer: 'answer' }]
    }))
    store.setState({ currentSchemaId: 'lightup', showConstraintLayer: true, showAnswerLayer: true,
      activeLayer: 'answer', puzzle: { ...puzzle, problem, answer } })
    store.getState().setZoom(2.5)
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
  })
}


export const before = [2, ['cell-0-0'], []]
export const after = [4, [], ['a|b', 'cell-0-0']]
export const viewport = { width: 1220, height: 790 }

export async function run(page) {
  const check = other => checkFixture(page, { checks: ['checkLightConflict', 'checkUnlit'],
    answer: { symbols: [[0, 'circle'], [other, 'circle']] } })
  const diagonal = await check(3)
  const adjacent = await check(1)
  await showAnswer(page)
  const count = await page.locator('#puzzle-canvas polygon[fill="#ffe08a"]').count()
  return [count, errors(diagonal, 'checkUnlit'), errors(adjacent, 'checkLightConflict')]
}
