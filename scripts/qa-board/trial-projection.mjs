export const before = { strokes: 1, verticals: 0 }
export const after = { strokes: 3, verticals: 1 }

export async function run(page) {
  await page.evaluate(async () => {
    const store = window.qaStore
    const file = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.json())
    const { createEmptyElements } = await import('/src/store/slices/elements/state.ts')
    const top = { ...file.state.answer.lines.l0, thickness: 'thick', style: 'double' }
    const wall = { ...top, id: 'wall', from: undefined, to: undefined, fromType: undefined, toType: undefined,
      edgeId: 'border / 1', lineTarget: 'wall', style: 'solid' }
    file.state.answer = {}
    if (!store.getState().importPuzzle(JSON.stringify(file))) throw Error('Unable to import')
    store.getState().setZoom(2)
    window.qaAnswer = { ...createEmptyElements(), lines: { l0: top }, walls: { wall } }
  })
  await page.locator('.number-layer-problem text').first().waitFor()
  await page.evaluate(() => {
    window.qaStore.setState({ trialStage: 1, trialStack: [window.qaAnswer], showAnswerLayer: true })
  })
  const trial = page.locator('.trial-layer-0')
  await trial.waitFor({ state: 'attached' })
  return { strokes: await trial.locator('line').count(),
    verticals: await trial.locator('line[x1="84"][x2="84"]').count() }
}
