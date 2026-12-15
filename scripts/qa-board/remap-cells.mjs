export const before = ['3']
export const after = ['1', '2']

export async function run(page) {
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').find(entry =>
      new URL(entry.name).pathname === '/src/store/puzzleStore.ts')?.name
    if (!url) throw Error('Puzzle Kit store was not loaded')
    const { usePuzzleStore: store } = await import(url)
    const { remapPuzzleElements } = await import('/src/utils/topology/resize.ts')
    const file = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.json())
    const { n0 } = file.state.problem.numbers
    file.state.answer = {}
    file.state.problem.numbers = {
      'note-a-1': { ...n0, id: 'note-a-1', value: '1' },
      moved: { ...n0, id: 'moved', cellId: 'old', value: '2' },
      gone: { ...n0, id: 'gone', cellId: 'a', value: '3' },
    }
    file.state.problem = remapPuzzleElements(file.state.problem, new Map([['old', 'cell-0-0']]), ['a'])
    if (!store.getState().importPuzzle(JSON.stringify(file))) throw Error('Unable to import')
    store.getState().setZoom(2)
  })
  const numbers = page.locator('.number-layer-problem text')
  await numbers.first().waitFor()
  return numbers.allTextContents()
}
