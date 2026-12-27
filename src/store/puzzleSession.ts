import type { PuzzleStore } from './slices/types';

/** Snapshot inputs shared by the master and tab drafts. View preferences
 * such as layer visibility are handled independently by each entry point. */
export const draftFields = [
  'documentToken', 'grid', 'puzzle', 'topology', 'useTopology', 'topologyPreset', 'topologyIntensity',
  'currentSchemaId', 'currentInputMode', 'validationOverrides', 'highlightOverrides',
  'showConstraintLayer', 'savedInputModes',
] as const satisfies readonly (keyof PuzzleStore)[];

/** Fresh editing state to apply together with a successfully replaced puzzle.
 * Viewport/tool preferences survive imports. New may override the viewport.
 * Clear the history manager only after the replacement has succeeded.
 */
export function freshPuzzleSession(state: Pick<PuzzleStore, 'canvas'>) {
  return {
    documentToken: {},
    gridChangeBlocked: false,
    previewTopology: null,
    previewGrid: null,
    previewState: null,
    canvas: { ...state.canvas, isDrawing: false, isDragging: false, selection: [] },
    selectedElements: [],
    annotationSelection: null,
    hoverCell: null,
    cursorCell: null,
    numberSelection: null,
    highlightedLineIds: [],
    drawingLineIds: [],
    lastValidationResult: null,
    isValidationModalOpen: false,
    showCorrectMessage: false,
    hasShownCorrectMessage: false,
    trialStage: 0,
    trialStack: [],
  } satisfies Partial<PuzzleStore>;
}
