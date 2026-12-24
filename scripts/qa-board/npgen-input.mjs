export const before = ["1"]
export const after = ["1","2","1"]

export async function run(page) {
  await page.evaluate(async () => {
    const store = window.qaStore
    const file = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.json())
    file.state.answer = {}
    if (!store.getState().importPuzzle(JSON.stringify(file))) throw Error('Unable to import')
    store.getState().setZoom(2)
    const { npgenResultToPuzzleState } = await import('/src/npgen/puzzleAdapter.ts')
    const result = {
      problem: [1, 2, 0, 1], pattern: [1, 1, 0, 1], solution: [1, 2, 2, 1],
      blockLabels: [1, 2, 2, 1], groupLabels: [], difficulty: 0, answerKind: 'unique',
      vertical: true, horizontal: true, diagonal: false, defaultBlock: true,
    }
    const puzzle = npgenResultToPuzzleState(result, false, store.getState())
    store.setState({ puzzle, showProblemLayer: true })
  })
  await page.locator('.number-layer-problem text').first().waitFor()
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  return page.locator('.number-layer-problem text').allTextContents()
}
