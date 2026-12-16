import { restoreKakuroClues } from './kakuro';
/**
 * Puzzle Export Utilities
 *
 * Functions for optimizing puzzle data for export/import.
 * Strips redundant fields like 'layer' which can be inferred from structure.
 */

import type {
  DataLayerType, LayerType, LineElement, MulticolorSurfaceElement, PenpaDirectionalClue,
  PuzzleElements, PuzzleState,
} from '../types';
import { generateLineId } from './idGenerator';
import { mergeDirectionalCluesIntoNumbersForLayer, type PuzzleElementsWithDirectionalClues } from './legacyDirectionalClues';
import { getDirectionalCluesFromElements } from './numberEntries';

// A layer is implicit in the containing collection. Older files can include it.
// Auxiliary fields (room maps, outside clues, etc.) keep their original shape.
type Layered = { layer: DataLayerType };
type FileElement<T extends Layered> = Omit<T, 'layer'> & { layer?: LayerType };
type FileCategory<T> = T extends Record<string, infer E extends Layered>
  ? Record<string, FileElement<E>>
  : T;
type FileElements = {
  [K in keyof PuzzleElementsWithDirectionalClues]: FileCategory<PuzzleElementsWithDirectionalClues[K]>;
};
type FileState = {
  problem: FileElements;
  answer: FileElements;
  multicolorSurfaces?: Record<string, FileElement<MulticolorSurfaceElement>>;
  solutionArea?: PuzzleState['solutionArea'];
};

type FileInput = Omit<FileState, 'problem' | 'answer'> & {
  problem?: Partial<FileElements>;
  answer?: Partial<FileElements>;
};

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
function stripLayerFromElements<T extends Layered>(
  elements: Record<string, T>
): Record<string, FileElement<T>> {
  const result: Record<string, FileElement<T>> = Object.create(null);
  for (const [id, element] of Object.entries(elements)) {
    if (element && typeof element === 'object') {
      const copy: FileElement<T> = { ...element };
      delete copy.layer;
      result[id] = copy;
    }
  }
  return result;
}

/**
 * Strip layer from all elements in a PuzzleElements object
 */
function stripLayerFromPuzzleElements(elements: PuzzleElements): FileElements {
  const directionalClueEntries = getDirectionalCluesFromElements(elements);
  const directionalCluesRecord: Record<string, PenpaDirectionalClue> = Object.create(null);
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
export function restoreLayerToElements<T extends object>(
  elements: Record<string, T>,
  layer: DataLayerType
): Record<string, Omit<T, 'layer'> & Layered> {
  const result: Record<string, Omit<T, 'layer'> & Layered> = Object.create(null);
  for (const [id, element] of Object.entries(elements)) {
    result[id] = { ...element, layer };
  }
  return result;
}

/**
 * Restore layer to all elements in a PuzzleElements object
 */
export function restoreLayerToPuzzleElements(
  elements: Partial<FileElements>,
  layer: DataLayerType
): PuzzleElements {
  const lines = restoreLayerToElements(elements.lines || {}, layer);
  const legacyEdges = restoreLayerToElements(elements.edges || {}, layer);
  const legacyWalls = restoreLayerToElements(elements.walls || {}, layer);
  const mergedLines = mergeLegacyLines(
    mergeLegacyLines(lines, legacyEdges, 'edge'),
    legacyWalls,
    'wall'
  );
  const { vertexSurfaces, lineGroups, ...fields } = elements;
  const restored: PuzzleElementsWithDirectionalClues = {
    ...fields,
    ...(elements.clueCells !== undefined ? { clueCells: restoreKakuroClues(elements.clueCells) } : {}),
    ...(lineGroups ? { lineGroups: restoreLayerToElements(lineGroups, layer) } : {}),
    surfaces: restoreLayerToElements(elements.surfaces || {}, layer),
    ...(vertexSurfaces ? { vertexSurfaces: restoreLayerToElements(vertexSurfaces, layer) } : {}),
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
export function optimizePuzzleStateForExport(puzzleState: PuzzleState): FileState {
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
export function restorePuzzleStateFromExport(data: FileInput): PuzzleState {
  const normalizeMulticolorSurfaces = (
    multicolorSurfaces: NonNullable<FileState['multicolorSurfaces']>
  ): Record<string, MulticolorSurfaceElement> => {
    const result: Record<string, MulticolorSurfaceElement> = Object.create(null);
    for (const [id, element] of Object.entries(multicolorSurfaces)) {
      if (!element || typeof element !== 'object') continue;
      const layer = element.layer === 'answer' ? 'answer' : 'problem';
      result[id] = { ...element, layer };
    }
    return result;
  };

  // Normalize every category, including boards with no surfaces and mixed legacy records.
  const { multicolorSurfaces, problem, answer, ...fields } = data;
  return {
    ...fields,
    problem: restoreLayerToPuzzleElements(problem || {}, 'problem'),
    answer: restoreLayerToPuzzleElements(answer || {}, 'answer'),
    ...(multicolorSurfaces ? { multicolorSurfaces: normalizeMulticolorSurfaces(multicolorSurfaces) } : {}),
  };
}
