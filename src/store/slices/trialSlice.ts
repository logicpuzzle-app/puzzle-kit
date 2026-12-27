/**
 * Trial Slice - Trial mode state management
 *
 * Based on pzprjs trial mode implementation.
 * Allows speculative input that can be accepted or rejected.
 */

import type { PuzzleStore, TrialSlice, SliceCreator } from './types';

/**
 * Default trial mode colors (pzprjs-style)
 * Different colors for different trial depth levels
 */
const DEFAULT_TRIAL_COLORS = [
  '#FF8888', // Level 1 - Light red
  '#88FF88', // Level 2 - Light green
  '#8888FF', // Level 3 - Light blue
  '#FFFF88', // Level 4 - Light yellow
  '#FF88FF', // Level 5 - Light magenta
  '#88FFFF', // Level 6 - Light cyan
];

function reject(state: PuzzleStore, set: Parameters<SliceCreator<TrialSlice>>[0], all: boolean) {
  const { trialStack, historyManager, puzzle } = state;
  if (!trialStack.length) return;
  const stage = all ? 0 : trialStack.length - 1;
  historyManager.finishTrial(false, all);
  set({
    trialStage: stage, trialStack: trialStack.slice(0, stage),
    puzzle: { ...puzzle, answer: trialStack[stage] },
    selectedElements: [], annotationSelection: null,
    highlightedLineIds: [], drawingLineIds: [],
    canvas: { ...state.canvas, selection: [], isDrawing: false, isDragging: false },
  });
}

export const createTrialSlice: SliceCreator<TrialSlice> = (set, get) => ({
  trialStage: 0,
  trialStack: [],
  trialColors: DEFAULT_TRIAL_COLORS,

  enterTrial: () => {
    const { puzzle, trialStack, historyManager } = get();
    // Retain the complete immutable layer, including optional line groups
    // and vertex notes. Structural edits project each saved layer separately.
    historyManager.enterTrial();
    set({ trialStage: trialStack.length + 1, trialStack: [...trialStack, puzzle.answer] });
  },

  acceptTrial: () => {
    const { trialStack, historyManager } = get();
    if (!trialStack.length) return;
    historyManager.finishTrial(true);
    set({ trialStage: trialStack.length - 1, trialStack: trialStack.slice(0, -1) });
  },

  rejectTrial: () => reject(get(), set, true),
  rejectCurrentTrial: () => reject(get(), set, false),

  isInTrial: () => {
    return get().trialStage > 0;
  },

  getCurrentTrialColor: () => {
    const { trialStage, trialColors } = get();
    if (trialStage === 0) {
      return null;
    }
    // Use modulo to cycle through colors for deep nesting
    return trialColors[(trialStage - 1) % trialColors.length];
  },
});
