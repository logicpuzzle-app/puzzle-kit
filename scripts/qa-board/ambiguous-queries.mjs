export const before = ['left', 'whole']
export const after = [null, 'whole']

export async function run(page) {
  return page.evaluate(async () => {
    const { buildTopologyFromCells } = await import('/src/utils/topology/builder.ts')
    const { findCellByIndex } = await import('/src/utils/topology/queries.ts')
    const store = window.qaStore
    const { grid, puzzle } = store.getState()
    const topology = buildTopologyFromCells([
      { id: 'left', index: [0, 0], vertices: [{x:40,y:40}, {x:140,y:40}, {x:40,y:140}] },
      { id: 'right', index: [0, 0], vertices: [{x:140,y:40}, {x:140,y:140}, {x:40,y:140}] },
      { id: 'whole', index: [0, 1], vertices: [{x:140,y:40}, {x:240,y:40}, {x:240,y:140}, {x:140,y:140}] },
    ])
    const found = [0, 1].map(col => findCellByIndex(topology, 0, col))
    const surfaces = {}
    for (const cell of found) {
      if (cell) surfaces[cell.id] = { id: cell.id, cellId: cell.id, layer: 'problem', color: '#007bb3' }
    }
    store.setState({ grid: { ...grid, cellSize: 100, outerPadding: 40, rows: 1, cols: 2 },
      topology, useTopology: true, puzzle: { ...puzzle, problem: { ...puzzle.problem, surfaces } } })
    store.getState().setZoom(2)
    return found.map(cell => cell?.id ?? null)
  })
}
