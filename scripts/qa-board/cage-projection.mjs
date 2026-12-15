export const before = 0
export const after = 6

export async function run(page) {
  await page.evaluate(async () => {
    const store = window.qaStore
    const file = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.json())
    file.state.answer = {}
    if (!store.getState().importPuzzle(JSON.stringify(file))) throw Error('Unable to import')
    store.getState().setZoom(2)
    const { puzzle } = store.getState()
    const cages = { a: { id: 'a', layer: 'problem', cells: ['a|b', 'A'],
      style: 'dashed', color: '#00649a', label: '5' } }
    store.setState({ puzzle: { ...puzzle, problem: { ...puzzle.problem, cages } } })
  })
  await page.locator('.number-layer-problem text').first().waitFor()
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  return page.locator('.special-layer-problem line').count()
}
