export const before = { useTopology: true, preset: 'radial' }
export const after = { useTopology: false, preset: 'square' }

export async function run(page) {
  return page.evaluate(async () => {
    const store = window.qaStore
    const { loadPuzzleData } = await import('/src/components/toolbar/menu/importHandlers.ts')
    store.getState().newPuzzle({ gridType: 'square', rows: 4, cols: 6, cellSize: 48 })
    const legacy = JSON.parse(store.getState().exportPuzzle())
    delete legacy.topologySettings
    store.getState().setUseTopology(true)
    store.getState().setTopologyPreset('radial')
    store.getState().setTopologyIntensity(0.68)
    store.getState().applyTopologyPreset()
    loadPuzzleData(store, legacy)
    store.getState().setZoom(1.5)
    store.getState().setPan(105, 70)
    const { useTopology, topologyPreset: preset } = store.getState()
    return { useTopology, preset }
  })
}
