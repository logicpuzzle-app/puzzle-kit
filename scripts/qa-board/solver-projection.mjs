export const before = [[52, 52, 84, 20]]
export const after = [[20, 20, 84, 20], [84, 20, 84, 84]]

export async function run(page) {
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').find(entry =>
      new URL(entry.name).pathname === '/src/store/puzzleStore.ts')?.name
    if (!url) throw Error('Puzzle Kit store was not loaded')
    const { usePuzzleStore: store } = await import(url)
    window.qaStore = store
    const file = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.json())
    const { createEmptyElements } = await import('/src/store/slices/elements/state.ts')
    const top = { ...file.state.answer.lines.l0, thickness: 'thick' }
    const wall = { ...top, id: 'wall', from: undefined, to: undefined, fromType: undefined, toType: undefined,
      edgeId: 'border / 1', lineTarget: 'edge' }
    file.state.answer = {}
    if (!store.getState().importPuzzle(JSON.stringify(file))) throw Error('Unable to import')
    store.getState().setZoom(2)
    window.qaAnswer = { ...createEmptyElements(), lines: { l0: top, wall } }
  })
  await page.locator('.number-layer-problem text').first().waitFor()
  await page.evaluate(() => {
    window.qaStore.getState().enterSolverMode({ success: true, status: 'solved',
      answer: window.qaAnswer })
  })
  await page.locator('.solver-layer').waitFor({ state: 'attached' })
  return page.locator('.solver-layer line').evaluateAll(nodes =>
    nodes.map(line => ['x1', 'y1', 'x2', 'y2'].map(attr => Number(line.getAttribute(attr)))))
}
