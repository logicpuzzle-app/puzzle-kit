export const before = ['1', '2', '3', '4']
export const after = ['1', '2', '3', '4', '2']

export async function run(page) {
  await page.evaluate(async () => {
    const { parsePuzzlinkUrl } = await import('/src/utils/penpaCompat.ts')
    const { loadPuzzleData } = await import('/src/components/toolbar/menu/importHandlers.ts')
    const file = parsePuzzlinkUrl('https://puzz.link/p?sudoku/4/4/12342')
    if (!file) throw Error('Unable to parse')
    loadPuzzleData(window.qaStore, file)
    window.qaStore.getState().setZoom(2)
  })
  const digits = page.locator('.number-layer-problem text')
  await digits.first().waitFor()
  return digits.allTextContents()
}
