export const before = '(1,1)→(1,2)'
export const after = '+(1,1)→+(1,2)'

export const detail = page => page.locator('.max-h-80').filter({ has: page.locator('span.truncate') })

export async function run(page) {
  await page.evaluate(async () => {
    const store = window.qaStore
    const file = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.json())
    const line = file.state.answer.lines.l0
    file.state.answer = {}
    delete file.constraintSettings
    if (!store.getState().importPuzzle(JSON.stringify(file))) throw Error('Unable to import')
    store.getState().setZoom(2)
    const { puzzle } = store.getState()
    store.setState({ puzzle: { ...puzzle, answer: { ...puzzle.answer, lines: { l0: line } } } })
    store.getState().setActiveLayer('answer')
    store.getState().setTool('line-normal', 'line')
  })
  await page.locator('.number-layer-problem text').first().waitFor()
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  return page.locator('.max-h-80 span.truncate').first().textContent()
}
