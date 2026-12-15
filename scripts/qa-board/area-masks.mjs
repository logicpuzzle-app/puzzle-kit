export const before = {"polygons":0,"borders":4}
export const after = {"polygons":3,"borders":4}

export async function run(page) {
  await page.evaluate(async () => {
    const store = window.qaStore
    const file = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.json())
    file.state.answer = {}
    if (!store.getState().importPuzzle(JSON.stringify(file))) throw Error('Unable to import')
    store.getState().setZoom(2)
    const { puzzle } = store.getState()
    store.setState({ puzzle: { ...puzzle, solutionArea: { enabled: true, cells: ['cell-0-0'] } } })
  })
  await page.locator('.number-layer-problem text').first().waitFor()
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  return {
    polygons: await page.locator('.solution-area-mask-layer polygon').count(),
    borders: await page.locator('.solution-area-border-layer line').count(),
  }
}
