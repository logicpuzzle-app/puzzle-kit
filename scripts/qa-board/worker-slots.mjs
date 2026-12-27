export const before = [20, 20, 120, 120]
export const after = [120, 70, 220, 170]

export async function run(page) {
  await page.evaluate(async () => {
    const { solverRegistry } = await import('/src/solver/index.ts')
    const slitherlinkSolverAdapter = solverRegistry.get('slither')
    const { gridCellAt } = await import('/src/utils/gridReferences.ts')
    const store = window.qaStore
    const grid = { ...store.getState().grid, gridType: 'square', gridStyle: 'dots', rows: 2, cols: 2,
      cellSize: 50, outerPadding: 20, marginTop: 1, marginLeft: 2, marginRight: 0, marginBottom: 0 }
    store.getState().newPuzzle(grid)
    const { puzzle } = store.getState()
    const numbers = {}
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        const id = String(2*r+c)
        numbers[id] = { id, cellId: gridCellAt(grid, r, c), value: '2',
          position: 'center', size: 'medium', color: '#111', layer: 'problem' }
      }
    }
    const problem = { ...puzzle.problem, numbers }
    store.setState({ grid, puzzle: { ...puzzle, problem }, useTopology: false, topology: null })
    store.getState().setZoom(2)
    const result = await slitherlinkSolverAdapter.solve(grid, problem)
    if (!result.success) throw Error(result.error)
    store.getState().enterSolverMode(result)
  })
  await page.locator('.solver-layer').waitFor({ state: 'attached' })
  return page.locator('.solver-layer line').evaluateAll(lines => {
    if (lines.length !== 8) throw Error('Expected eight edges, got ' + lines.length)
    const values = axis => lines.flatMap(line => [1, 2].map(n => Number(line.getAttribute(axis+n))))
    return [Math.min(...values('x')), Math.min(...values('y')), Math.max(...values('x')), Math.max(...values('y'))]
  })
}
