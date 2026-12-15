export const before = 0
export const after = 2

export async function run(page) {
  await page.evaluate(async () => {
    const { parsePzprv3 } = await import('/src/utils/pzprv3Parser.ts')
    const { loadPuzzleData } = await import('/src/components/toolbar/menu/importHandlers.ts')
    const data = parsePzprv3('pzprv3/mashu/2/2/1 ./. 2/-1/1/-1 0/')
    if (!data.success) throw Error(data.error)
    loadPuzzleData(window.qaStore, { grid: data.grid, state: data.puzzle })
    window.qaStore.getState().setActiveLayer('answer')
    window.qaStore.getState().setZoom(3)
  })
  await page.locator('.symbol-layer-problem').waitFor({ state: 'attached' })
  return page.locator('.symbol-layer-answer > *').count()
}
