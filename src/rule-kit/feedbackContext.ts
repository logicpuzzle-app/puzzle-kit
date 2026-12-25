import { createContext, type RefObject } from 'react';
import type { PuzzleStore } from '../store/slices/types';
import type { ProgramViolation } from './programViolations';
import type { InstalledProgram } from './runtime';

/** Only the mounted workspace owns these transient marks. */
export interface CheckFeedback extends ProgramViolation {
  program: InstalledProgram;
  source: Pick<PuzzleStore, 'grid' | 'puzzle' | 'useTopology' | 'topology'>;
}

export const FeedbackContext = createContext<{
  issue?: CheckFeedback;
  setIssue: (issue?: CheckFeedback) => void;
  guide: RefObject<HTMLDetailsElement | null>;
} | null>(null);
