export const before = 0
export const after = 5

export async function run(page) {
  return page.evaluate(async () => {
    const { penroseP3FromPenpa, penpaIndexToCellId } = await import('/src/utils/topology/special/penroseP3.ts')
    const board = penroseP3FromPenpa(5, 5, 25)
    const { topology, points, centerlist } = board
    const upper = (a, b) => Math.abs(a.y - b.y) > 0.1 ? a.y - b.y : a.x - b.x
    const slots = [...centerlist].sort((a, b) => upper(points[a], points[b])).slice(0, 5)
    const ids = slots.map(slot => board.cellIds
      ? penpaIndexToCellId(slot, board) : penpaIndexToCellId(slot, centerlist, 5))
    const surfaces = Object.fromEntries(ids.map((cellId, n) => [n, {
      id: String(n), layer: 'problem', color: '#007bb3', cellId,
    }]))
    const store = window.qaStore
    const { puzzle, grid } = store.getState()
    store.setState({
      useTopology: true, topology, grid: { ...grid, gridType: 'penrose_P3', cellSize: 25, cols: 5,
        rows: Math.ceil(topology.cells.size / 5), penroseSide: 5, penroseOrder: 5 },
      puzzle: { ...puzzle, problem: { ...puzzle.problem, surfaces } },
    })
    store.getState().setZoom(1.8)
    const cells = [...topology.cells.values()].sort((a, b) => upper(a.center, b.center))
    return ids.filter((id, i) => id === cells[i].id).length
  })
}
