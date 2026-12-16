export const before = []
export const after = ["a|b"]

export async function run(page) {
  await page.evaluate(async () => {
    const store = window.qaStore
    const file = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.json())
    file.state.answer = {}
    file.state.problem.numbers = {}
    delete file.constraintSettings
    if (!store.getState().importPuzzle(JSON.stringify(file))) throw Error('Unable to import')
    store.getState().setZoom(2)
    store.getState().setActiveLayer('answer')
    store.getState().setTool('surface-fill', 'surface')
    store.getState().setToolSettings({ inputConstraint: 'noAdjacent', color: '#000000' })
    store.getState().addLine({ layer: 'answer', color: '#007bb3', style: 'solid', thickness: 'thick',
      lineTarget: 'edge', from: 'a|b', to: 'c', fromType: 'vertex', toType: 'vertex' })
  })
  await page.locator('.line-layer-answer').waitFor({ state: 'attached' })
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  const [x, y] = await page.locator('.line-layer-answer').evaluate(el => {
    const { center } = window.qaStore.getState().topology.cells.get('a|b')
    const p = new DOMPoint(center.x, center.y).matrixTransform(el.getScreenCTM())
    return [p.x, p.y]
  })
  await page.mouse.click(x, y)
  await page.mouse.move(4, 4)
  return page.evaluate(() => Object.values(window.qaStore.getState().puzzle.answer.surfaces).map(s => s.cellId))
}
