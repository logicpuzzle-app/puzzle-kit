export const before = ["M 52 52 L 116 52","M 52 116 L 116 116"]
export const after = ["M 52 116 L 116 116"]

export async function run(page) {
  await page.evaluate(async () => {
    const store = window.qaStore
    const file = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.json())
    file.state.answer = {}
    if (!store.getState().importPuzzle(JSON.stringify(file))) throw Error('Unable to import')
    store.getState().setZoom(2)
    const { puzzle } = store.getState()
    const common = { type: 'thermo', layer: 'problem', color: '#1475a4' }
    const specials = {
      lost: { ...common, id: 'lost', points: ['a|b', 'absent', 'cell-0-0'] },
      ok: { ...common, id: 'ok', points: ['A', 'a'] },
    }
    store.setState({ puzzle: { ...puzzle, problem: { ...puzzle.problem, numbers: {}, specials } } })
  })
  await page.locator('.special-layer-problem path').first().waitFor({ state: 'attached' })
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  return page.locator('.special-layer-problem path').evaluateAll(paths => paths.map(node => node.getAttribute('d')))
}
