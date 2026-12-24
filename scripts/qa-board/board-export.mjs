export const before = []
export const after = [{ type: 'v', row: 0, col: 1 }]

export async function run(page) {
  return page.evaluate(async () => {
    const { loadPuzzleData } = await import('/src/components/toolbar/menu/importHandlers.ts')
    const { exportToPenpaFormat, parsePenpaUrl } = await import('/src/utils/penpaCompat.ts')
    const { gridEdgeAt } = await import('/src/utils/gridReferences.ts')
    const { getEdgeIndexById } = await import('/src/utils/gridUtils.ts')
    const { createEmptyElements } = await import('/src/store/slices/elements/state.ts')
    const store = window.qaStore
    const grid = { ...store.getState().grid, rows: 2, cols: 3,
      marginTop: 2, marginLeft: 1, marginRight: 0, marginBottom: 0 }
    const state = { problem: createEmptyElements(), answer: createEmptyElements() }
    state.problem.lines.w = { id: 'w', lineTarget: 'wall',
      edgeId: gridEdgeAt(grid, 'v', grid.marginTop, grid.marginLeft + 1),
      color: '#000000', layer: 'problem', style: 'solid', thickness: 'thick' }
    const encoded = exportToPenpaFormat(grid, state)
    if (!encoded) throw Error('Unable to encode')
    const file = parsePenpaUrl('https://example.com/?p=' + encoded)
    loadPuzzleData(store, file)
    store.getState().setZoom(3)
    return Object.values(file.state.problem.lines).map(w => getEdgeIndexById(w.edgeId, file.grid))
  })
}
