export const before = 1
export const after = 2

export async function run(page) {
  await page.evaluate(async () => {
    const store = window.qaStore
    const file = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.json())
    file.state.answer = {}
    const source = JSON.stringify(file).replaceAll('"c"', '"d-e"').replaceAll('"b|c"', '"f"')
      .replaceAll('"β"', '"d"').replaceAll('"v/8"', '"e-f"')
    if (!store.getState().importPuzzle(source)) throw Error('Unable to import')
    store.getState().setZoom(2)
    store.getState().setActiveLayer('problem')
    const add = (from, to) => store.getState().addLine({
      layer: 'problem', directed: true, style: 'solid', color: '#007fb2', thickness: 'thick', from, to,
    })
    add('f', 'd-e')
    add('e-f', 'd')
  })
  await page.locator('.number-layer-problem text').first().waitFor()
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  return page.evaluate(() => Object.keys(window.qaStore.getState().puzzle.problem.lines).length)
}
