import { createContext, type RefObject } from 'react';
import type { PuzzleStore } from '../store/slices/types';
import type { RelationViolation } from './diagnostics/assess';
import type { ProgramViolation } from './programViolations';
import type { InstalledProgram } from './runtime';

/** Only the mounted workspace owns these transient marks. */
export type CheckFeedback = (ProgramViolation | RelationViolation) & {
  program: InstalledProgram;
  source: Pick<PuzzleStore, 'grid' | 'puzzle' | 'useTopology' | 'topology'>;
};

export function sameFeedbackBoard({ source }: CheckFeedback, { grid, puzzle, useTopology, topology }: CheckFeedback['source']) {
  return source.grid === grid && source.useTopology === useTopology && (!useTopology || source.topology === topology) &&
    source.puzzle.problem === puzzle.problem && source.puzzle.answer === puzzle.answer;
}

export const FeedbackContext = createContext<{
  issue?: CheckFeedback;
  setIssue: (issue?: CheckFeedback) => void;
  guide: RefObject<HTMLDetailsElement | null>;
} | null>(null);
