import { restoreKakuroClues } from './kakuro';
/**
 * Puzzle Export Utilities
 *
 * Functions for optimizing puzzle data for export/import.
 * Strips redundant fields like 'layer' which can be inferred from structure.
 */

import type { LayerType, LineElement, PuzzleElements, PuzzleState } from '../types';
import { generateLineId } from './idGenerator';
import { mergeDirectionalCluesIntoNumbersForLayer } from './legacyDirectionalClues';
import { getDirectionalCluesFromElements } from './numberEntries';

// In pre-unification files the collection identifies the target. Preserve
// record identity unless another collection already occupies that key.
function mergeLegacyLines(
  lines: Record<string, LineElement>,
  legacy: Record<string, LineElement>,
  fallbackTarget: 'edge' | 'wall',
): Record<string, LineElement> {
  const merged = new Map(Object.entries(lines));
  for (const [key, line] of Object.entries(legacy)) {
    let id = key;
    if (merged.has(key)) {
      do { id = generateLineId(); } while (merged.has(id) || Object.hasOwn(legacy, id));
    }
    merged.set(id, { ...line, id, lineTarget: line.lineTarget ?? fallbackTarget });
  }
  return Object.fromEntries(merged);
}

/**
 * Strip 'layer' field from all elements in a category (for export optimization)
 */
function stripLayerFromElements(
  elements: Record<string, any>
): Record<string, any> {
  const result: Record<string, any> = Object.create(null);
  for (const [id, element] of Object.entries(elements)) {
    if (element && typeof element === 'object') {
      const { layer, ...rest } = element;
      result[id] = rest;
    }
  }
  return result;
}

/**
 * Strip layer from all elements in a PuzzleElements object
 */
function stripLayerFromPuzzleElements(elements: PuzzleElements): Record<string, any> {
  const directionalClueEntries = getDirectionalCluesFromElements(elements);
  const directionalCluesRecord: Record<string, any> = Object.create(null);
  directionalClueEntries.forEach((clue, index) => {
    let key = clue.id ?? clue.cellId;
    if (directionalCluesRecord[key]) {
      key = `${key}-${index}`;
    }
    directionalCluesRecord[key] = clue;
  });

  return {
    ...elements,
    edges: stripLayerFromElements(elements.edges || {}),
    walls: stripLayerFromElements(elements.walls || {}),
    ...(elements.lineGroups ? { lineGroups: stripLayerFromElements(elements.lineGroups) } : {}),
    surfaces: stripLayerFromElements(elements.surfaces || {}),
    ...(elements.vertexSurfaces ? { vertexSurfaces: stripLayerFromElements(elements.vertexSurfaces) } : {}),
    lines: stripLayerFromElements(elements.lines || {}),
    numbers: stripLayerFromElements(elements.numbers || {}),
    symbols: stripLayerFromElements(elements.symbols || {}),
    cages: stripLayerFromElements(elements.cages || {}),
    specials: stripLayerFromElements(elements.specials || {}),
    boxLines: stripLayerFromElements(elements.boxLines || {}),
    directionalClues: stripLayerFromElements(directionalCluesRecord),
  };
}

/**
 * Restore 'layer' field to all elements in a category (for import)
 */
export function restoreLayerToElements(
  elements: Record<string, any>,
  layer: LayerType
): Record<string, any> {
  const result: Record<string, any> = Object.create(null);
  for (const [id, element] of Object.entries(elements)) {
    result[id] = { ...element, layer };
  }
  return result;
}

/**
 * Restore layer to all elements in a PuzzleElements object
 */
export function restoreLayerToPuzzleElements(
  elements: Record<string, any>,
  layer: LayerType
): PuzzleElements {
  const lines = restoreLayerToElements(elements.lines || {}, layer) as Record<string, LineElement>;
  const legacyEdges = restoreLayerToElements(elements.edges || {}, layer) as Record<string, LineElement>;
  const legacyWalls = restoreLayerToElements(elements.walls || {}, layer) as Record<string, LineElement>;
  const mergedLines = mergeLegacyLines(
    mergeLegacyLines(lines, legacyEdges, 'edge'),
    legacyWalls,
    'wall'
  );
  const restored: PuzzleElements & { directionalClues?: Record<string, any> } = {
    ...elements,
    ...(elements.clueCells !== undefined ? { clueCells: restoreKakuroClues(elements.clueCells) } : {}),
    ...(elements.lineGroups ? { lineGroups: restoreLayerToElements(elements.lineGroups, layer) } : {}),
    surfaces: restoreLayerToElements(elements.surfaces || {}, layer),
    ...(elements.vertexSurfaces ? { vertexSurfaces: restoreLayerToElements(elements.vertexSurfaces, layer) } : {}),
    lines: mergedLines,
    edges: {},
    walls: {},
    numbers: restoreLayerToElements(elements.numbers || {}, layer),
    symbols: restoreLayerToElements(elements.symbols || {}, layer),
    cages: restoreLayerToElements(elements.cages || {}, layer),
    specials: restoreLayerToElements(elements.specials || {}, layer),
    boxLines: restoreLayerToElements(elements.boxLines || {}, layer),
    directionalClues: restoreLayerToElements(elements.directionalClues || {}, layer),
  };
  return mergeDirectionalCluesIntoNumbersForLayer(restored);
}

/**
 * Optimize puzzle state for export by stripping redundant layer fields
 */
export function optimizePuzzleStateForExport(puzzleState: PuzzleState): Record<string, any> {
  return {
    problem: stripLayerFromPuzzleElements(puzzleState.problem),
    answer: stripLayerFromPuzzleElements(puzzleState.answer),
    ...(puzzleState.multicolorSurfaces && Object.keys(puzzleState.multicolorSurfaces).length > 0
      ? { multicolorSurfaces: puzzleState.multicolorSurfaces }
      : {}),
    ...(puzzleState.solutionArea ? { solutionArea: puzzleState.solutionArea } : {}),
  };
}

/**
 * Restore puzzle state from optimized export format
 */
export function restorePuzzleStateFromExport(data: Record<string, any>): PuzzleState {
  const normalizeMulticolorSurfaces = (
    multicolorSurfaces: Record<string, any> | undefined
  ): Record<string, any> | undefined => {
    if (!multicolorSurfaces) return undefined;
    const result: Record<string, any> = Object.create(null);
    for (const [id, element] of Object.entries(multicolorSurfaces)) {
      if (!element || typeof element !== 'object') continue;
      const layer = element.layer === 'answer' ? 'answer' : 'problem';
      result[id] = { ...element, layer };
    }
    return result;
  };

  // Normalize every category, including boards with no surfaces and mixed legacy records.
  return {
    ...data,
    problem: restoreLayerToPuzzleElements(data.problem || {}, 'problem'),
    answer: restoreLayerToPuzzleElements(data.answer || {}, 'answer'),
    ...(data.multicolorSurfaces
      ? { multicolorSurfaces: normalizeMulticolorSurfaces(data.multicolorSurfaces) }
      : {}),
  };
}
