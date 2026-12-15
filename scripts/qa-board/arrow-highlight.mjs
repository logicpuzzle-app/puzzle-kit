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
    problem.numbers = { hint: { id: 'hint', cellId: 'a|b', direction: 4, value: '1',
      color: '#000000', position: 'center', size: 'large', layer: 'problem' } }
    answer.surfaces = { fill: { id: 'fill', cellId: 'cell-0-0', color: '#000000',
      displayMode: 'fill', layer: 'answer' } }
    store.setState({ currentSchemaId: 'yajilin', showConstraintLayer: true, showAnswerLayer: true,
      activeLayer: 'answer', puzzle: { ...puzzle, problem, answer } })
    store.getState().setZoom(2.5)
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
  })
}

export const before = ['#000000', ['a|b'], []]
export const after = ['#8c8c8c', [], ['a|b']]
export const viewport = { width: 1130, height: 720 }

export async function run(page) {
  const zero = await checkFixture(page, { checks: ['checkArrowNumber'], highlights: ['yajilin.clue-satisfied'],
    hints: { numbers: [[0, '0', 4]] }, answer: { surfaces: [1] } })
  await showAnswer(page)
  const color = await page.locator('#puzzle-canvas text').filter({ hasText: /^1$/ }).first().getAttribute('fill')
  return [color, zero.outputs[0].textStyles.map(x => x.cellId), errors(zero, 'checkArrowNumber')]
}
