export const before = {"active":true,"lines":1}
export const after = {"active":false,"lines":0}

export async function run(page) {
  await page.evaluate(async () => {
    const store = window.qaStore
    const file = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.json())
    const line = file.state.answer.lines.l0
    file.state.answer = {}
    if (!store.getState().importPuzzle(JSON.stringify(file))) throw Error('Unable to import')
    store.getState().setZoom(2)
    const { createEmptyElements } = await import('/src/store/slices/elements/state.ts')
    store.getState().enterSolverMode({ success: true, status: 'solved',
      answer: { ...createEmptyElements(), lines: { l0: { ...line, thickness: 'thick' } } } })
  })
  await page.locator('.number-layer-problem text').first().waitFor()
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  await page.locator('.solver-layer line').first().waitFor({ state: 'attached' })
  await page.evaluate(async () => {
    const other = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.json())
    other.state.problem.numbers.n0.value = '1'
    other.state.answer = {}
    if (!window.qaStore.getState().importPuzzle(JSON.stringify(other))) throw Error('Unable to import second board')
    window.qaStore.getState().setZoom(2)
  })
  await page.locator('.number-layer-problem text').filter({ hasText: '1' }).waitFor()
  return {
    active: await page.evaluate(() => window.qaStore.getState().isSolverMode),
    lines: await page.locator('.solver-layer line').count(),
  }
}
