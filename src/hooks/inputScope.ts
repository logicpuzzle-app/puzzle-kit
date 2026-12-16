import type { PuzzleStore } from '../store/slices/types';

/** A grid edit changes geometry during its own drag. Other gestures are tied to one board. */
export function inputScopeChanged(state: PuzzleStore, previous: PuzzleStore, editingGrid = false) {
  return state.activeLayer !== previous.activeLayer || state.isPlayerMode !== previous.isPlayerMode ||
    state.useTopology !== previous.useTopology || state.canvas.panMode !== previous.canvas.panMode ||
    state.toolSettings.currentTool !== previous.toolSettings.currentTool ||
    state.currentSchemaId !== previous.currentSchemaId || state.currentInputMode !== previous.currentInputMode ||
    state.showConstraintLayer !== previous.showConstraintLayer ||
    state.gridEditMode !== previous.gridEditMode ||
    (!editingGrid && (state.grid !== previous.grid || state.topology !== previous.topology));
}
