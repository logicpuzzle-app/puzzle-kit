export const before = 3
export const after = 4

export async function run(page) {
  await page.evaluate(async () => {
    const store = window.qaStore
    const file = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.json())
    file.state.answer = {}
    file.state.problem.numbers = {}
    const source = JSON.stringify(file).replaceAll('"a|b"', '"d-e"').replaceAll('"cell-0-0"', '"f"')
      .replaceAll('"A"', '"d"').replaceAll('"a"', '"e-f"')
    if (!store.getState().importPuzzle(source)) throw Error('Unable to import')
    store.getState().setZoom(2)
    store.setState({ showAdjacency: true })
    store.getState().setZoom(3)
  })
  await page.locator('.adjacency-overlay line').first().waitFor({ state: 'attached' })
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  return page.locator('.adjacency-overlay line').count()
}
