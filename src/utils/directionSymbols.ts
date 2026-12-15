import type { PuzzleStore } from '../store/slices/types';
import type { SymbolElement } from '../types';
import { resolveCellSelection } from './cellSelection';
import { getEditableDataLayer } from './editPolicy';
import { resolveBoardPoint } from './lineReferences';
import { shouldAllowOutboardForTool } from './outboardPolicy';

/** Single-direction arrow symbols that use rotation */
export const SINGLE_DIRECTION_ARROWS: readonly string[] = [
  'arrow_N',
  'arrow_B',
  'arrow_S',
  'arrow_Short',
  'arrow_GP',
  'arrow_double',
  'triangle',
  'triangle-filled',
];

/** Multi-direction arrow symbols that use directions array */
export const MULTI_DIRECTION_ARROWS: readonly string[] = [
  'arrow_cross',
  'arrow_eight',
  'arrow_fourtip',
  'arrow_fouredge',
];

export function directionMode(symbolType: string) {
  if (SINGLE_DIRECTION_ARROWS.includes(symbolType)) return 'single';
  if (MULTI_DIRECTION_ARROWS.includes(symbolType)) return 'multi';
  return null;
}

export type DirectionEdit =
  | { type: 'color'; color: string }
  | { type: 'shape' }
  | { type: 'angle'; rotation: number }
  | { type: 'directions'; directions: boolean[]; directionAngles: number[] };

/** Resolve a cursor cell and at most one arrow of the active kind on this board. */
export function directionTarget(state: PuzzleStore) {
  const { toolSettings, activeLayer, cursorCell } = state;
  const layer = getEditableDataLayer(activeLayer, state.isPlayerMode);
  const tool = toolSettings.currentTool;
  if (!layer || cursorCell === null || !tool.startsWith('symbol-') ||
      toolSettings.symbolSubMode !== 'direction' || !toolSettings.symbolGridPoints?.includes('cell')) return null;
  const symbolType = tool.slice('symbol-'.length);
  const mode = directionMode(symbolType);
  if (!mode || !resolveCellSelection(state, { cellId: cursorCell })) return null;
  if (state.useTopology && state.topology?.cells.get(cursorCell)?.outboard &&
      !shouldAllowOutboardForTool(tool, activeLayer)) return null;

  let symbol: SymbolElement | undefined;
  for (const candidate of Object.values(state.puzzle[layer].symbols)) {
    if (candidate.cellId !== cursorCell || directionMode(candidate.symbolType) !== mode) continue;
    const point = resolveBoardPoint(candidate.cellId, candidate.pointType, state);
    if (!point) return null;
    if (point.type !== 'cell') continue;
    if (symbol) return null;
    symbol = candidate;
  }
  return { cellId: cursorCell, layer, mode, symbolType, symbol };
}
