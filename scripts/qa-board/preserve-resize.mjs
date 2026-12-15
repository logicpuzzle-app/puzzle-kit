export const before = { grid: 'hex', rows: 3, warning: false }
export const after = { grid: 'square', rows: 2, warning: true }

export async function run(page) {
  const current = await page.evaluate(async () => {
    const store = window.qaStore
    const file = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.json())
    file.state.answer = {}
    if (!store.getState().importPuzzle(JSON.stringify(file))) throw Error('Unable to import')
    store.getState().setZoom(2)
    store.getState().resizeGrid({ gridType: 'hex', rows: 3 })
    const { grid } = store.getState()
    return { grid: grid.gridType, rows: grid.rows }
  })
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  return { ...current, warning: await page.getByRole('alert').isVisible() }
}
