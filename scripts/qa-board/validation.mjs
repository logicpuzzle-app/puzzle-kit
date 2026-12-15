export async function checkFixture(page, { checks = [], highlights = [], hints = {}, answer = {}, rooms = false }) {
  return page.evaluate(async options => {
    const { runDataDrivenValidation } = await import('/src/constraints/validators/index.ts')
    const { getHighlightProvider } = await import('/src/constraints/highlights/index.ts')
    const store = window.qaStore ?? (await import('/src/store/puzzleStore.ts')).usePuzzleStore
    const file = await fetch('/e2e/fixtures/slitherlink-opaque-board.json').then(r => r.text())
    if (!store.getState().importPuzzle(file)) throw Error('Import failed')
    const { grid, topology, puzzle } = store.getState()
    const cells = Array.from(topology.cells.values())
    const at = (r, c) => cells.find(cell => cell.index[0] === r && cell.index[1] === c).id
    const ids = [at(0,0), at(0,1), at(1,0), at(1,1)]
    function layer(input, name) {
      const out = { ...puzzle[name], numbers: {}, surfaces: {}, symbols: {}, lines: {} }
      for (const kind of ['numbers', 'surfaces', 'symbols', 'lines']) {
        for (const [index, item] of (input[kind] ?? []).entries()) {
          const [pos, value, direction] = Array.isArray(item) ? item : [item]
          const id = kind + index
          const common = { id, layer: name, color: '#000000' }
          const cell = { ...common, cellId: ids[pos] }
          out[kind][id] = kind === 'numbers' ? { ...cell, position: 'center', value, size: 'medium', direction }
            : kind === 'symbols' ? { ...cell, symbolType: value, rotation: 0, size: 'large', pointType: 'cell' }
            : kind === 'lines' ? { ...common, from: ids[pos], to: ids[value], fromType: 'cell', toType: 'cell',
                lineTarget: 'cell', style: 'solid', thickness: 'normal' }
            : { ...cell, displayMode: 'fill' }
        }
      }
      return out
    }
    const problem = layer(options.hints, 'problem')
    const answer = layer(options.answer, 'answer')
    if (options.rooms) problem.roomMap = Object.fromEntries(ids.map(id => [id, 0]))
    const state = { problem, answer }
    const schema = { pid: 'qa', problem: [], answer: [], validation: options.checks.map(id =>
      ({ id, defaultOn: true, pzpr: { checklist: [id], failcodes: [id] } })) }
    const result = runDataDrivenValidation(state, grid, schema, {}, topology, 'topology')
    if (result.undecided) throw Error('Could not validate the fixture')
    const ctx = { puzzle: state, grid, schema, topology, referenceMode: 'topology', activeLayer: 'answer' }
    const outputs = options.highlights.map(id => getHighlightProvider(id)(ctx, { id }))
    return { ids, errors: result.errors.map(e => [e.ruleId, e.failcode, e.elements ?? []]), outputs }
  }, { checks, highlights, hints, answer, rooms })
}

export function errors(result, key) {
  const record = result.errors.find(([rule]) => rule === key)
  return record ? (record[2].length ? record[2] : ['位置情報なし']) : []
}

export function ids(keys) {
  return keys.length ? keys.join(' ／ ') : 'なし'
}
