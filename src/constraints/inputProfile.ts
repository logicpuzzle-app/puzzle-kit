import { constraintCatalog } from './ConstraintCatalog';
import type { ConstraintSchema } from './types';

type Selection = string | ConstraintSchema | null | undefined;
function schema(selection: Selection) {
  return typeof selection === 'string' ? constraintCatalog.getSchema(selection) : selection;
}

export const freeDrawing = (s: Selection) => !!schema(s)?.freeDrawing;
export const usesSplitSums = (s: Selection) => !!schema(s)?.problem.some(rule => rule.input?.clue === 'split-sums');
export const locksGivens = (s: Selection) => !!schema(s)?.answer.some(rule => rule.input?.lockGivens);
export const roomSource = (s: Selection) => schema(s)?.problem.find(rule => rule.input?.rooms)?.input?.rooms;
export const numberBounds = (s: Selection) => schema(s)?.answer.find(rule => rule.input?.numbers)?.input?.numbers;

export function validAnswerNumber(s: Selection, value: string) {
  const bounds = numberBounds(s);
  if (!bounds) return true;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= bounds.min && n <= bounds.max && String(n) === value;
}

export function answerDigits(s: Selection) {
  const bounds = numberBounds(s);
  return bounds && String(bounds.max).length;
}

export const outsideKind = (s: Selection) => schema(s)?.problem.find(rule => rule.input?.outside)?.input?.outside;
export const usesRingClues = (s: Selection) => !!schema(s)?.problem.some(rule => rule.input?.clue === 'ring-runs');
export const fillProfile = (s: Selection) => schema(s)?.problem.find(rule => rule.input?.fill)?.input?.fill;
export const givenShading = (s: Selection) => schema(s)?.problem.find(rule => rule.input?.shading)?.input?.shading;
