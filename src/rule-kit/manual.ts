import type { DrawingHint, RuleDocument, RuleLanguage } from './catalog.js';
import type { ToolCategory, ToolType } from '../types/index.js';

export const drawingTools = {
  number: ['number-normal', 'number'],
  shade: ['surface-fill', 'surface'],
  line: ['line-normal', 'line'],
  edge: ['edge-normal', 'edge'],
  border: ['wall-normal', 'wall'],
  text: ['text-free', 'text'],
  circle: ['symbol-circle', 'symbol'],
  star: ['symbol-star', 'symbol'],
  arrow: ['symbol-arrow', 'symbol'],
  cross: ['symbol-cross', 'symbol'],
  dot: ['surface-dot', 'surface'],
} as const satisfies Record<string, readonly [ToolType, ToolCategory]>;

export type DrawingTool = keyof typeof drawingTools;
export interface DrawingSet {
  name: string;
  grid: 'square' | 'hex';
  inputs: { problem: DrawingTool; answer: DrawingTool };
  language: RuleLanguage;
  constraints: { type: 'manual'; text: string; ref: string }[];
  solver: null;
}

// Classification is a reversible choice of *initial tool*. It is never
// interpreted as permission to infer a new constraint or certify a solution.
function suggestedTool(hint: DrawingHint | undefined): DrawingTool {
  switch (hint?.writes) {
    case 'lines': return hint.targets.includes('vertex') || hint.targets.includes('edge') ? 'edge' : 'line';
    case 'boundaries': return 'edge';
    case 'shaded-cells': return 'shade';
    case 'numbers': return 'number';
    case 'letters': case 'rule-or-answer': return 'text';
    case 'objects': return 'circle';
    default: return 'shade';
  }
}

export function manualSet(doc: RuleDocument, lang: RuleLanguage = 'ja'): DrawingSet {
  const source = doc.record;
  const available = (l: RuleLanguage) => source ? source[l]?.split(/\r?\n/) ?? [] : doc[l];
  const language = available(lang).length ? lang : lang === 'ja' ? 'en' : 'ja';
  const answer = suggestedTool(source?.drawing);
  const problem = answer === 'text' ? 'text' : 'number';
  return {
    name: source?.name ?? doc.name,
    grid: source?.drawing?.grid ?? 'square',
    inputs: { problem, answer }, language,
    constraints: available(language).flatMap((text, i) => text.trim() ? [{
      type: 'manual', text, ref: `/${source ? 'record/' : ''}${language}/${i}`,
    }] : []),
    solver: null,
  };
}
