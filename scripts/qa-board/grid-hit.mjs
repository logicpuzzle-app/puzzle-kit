export const before = []
export const after = [['vertex-1-4', 'vertex-2-4']]

export async function run(page) {
  await page.evaluate(() => {
    const store = window.qaStore
    const grid = { ...store.getState().grid, gridType: 'square', rows: 2, cols: 2, marginLeft: 2,
      marginTop: 1, marginRight: 0, marginBottom: 0, outerPadding: 20, cellSize: 40 }
    store.getState().newPuzzle(grid)
    store.setState({ grid, useTopology: false, topology: null, showConstraintLayer: false })
    store.getState().setZoom(2)
    store.getState().setActiveLayer('problem')
    store.getState().setTool('line-normal', 'line')
    store.getState().setToolSettings({ lineDirections: ['orthogonal'], lineGridPoints: ['vertex'], lineHalfMode: false })
  })
  const layer = page.locator('.line-layer-problem')
  await layer.waitFor({ state: 'attached' })
  const [from, to] = await layer.evaluate(el => [60, 100].map(y => {
    const p = new DOMPoint(180, y).matrixTransform(el.getScreenCTM())
    return [p.x, p.y]
  }))
  await page.mouse.move(...from)
  await page.mouse.down()
  await page.mouse.move(...to, { steps: 6 })
  await page.mouse.up()
  await page.mouse.move(4, 4)
  return page.evaluate(() =>
    Object.values(window.qaStore.getState().puzzle.problem.lines).map(line => [line.from, line.to]))
}
