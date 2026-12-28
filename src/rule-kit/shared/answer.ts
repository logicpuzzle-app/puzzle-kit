import { algorithm } from '../../algorithms/runtime';
import type { SolveResult } from '../../solver/types';
import { createEmptyElements } from '../../store/slices/elements/state';
import type { LineElement, NumberElement, PuzzleElements, SurfaceElement, SymbolElement } from '../../types';
import { generateId } from '../../utils/idGenerator';
import { onlyMarks } from '../boardInput';
import { InvalidSolution } from '../programResult';
import { initialLayer, type BoardWithGenre, type InputModule, type InputProfile } from './profile';
import { lineSlot, requireInput, stroke } from './marks';
import type { InputTargets, Target } from './targets';

export type Entry = LineElement | NumberElement | SurfaceElement | SymbolElement;
type Value = number | null;
export type CheckedLayer = ReturnType<typeof checkedLayer>;

export function checkedLayer(spec: InputProfile, api: InputModule, board: BoardWithGenre, targets: InputTargets) {
  const { layer } = spec;
  const fixed = initialLayer(api, spec, board);
  const options = api.genreOptions(spec.genre, board);
  const tools = options.tools?.[layer as keyof typeof options.tools];
  const choices = typeof tools === 'function' ? tools(board) : tools;
  const max = layer === 'value' ? options.valueMax?.(board) : choices ? Math.max(...choices.map(([n]) => Number(n))) : 1;
  requireInput(fixed?.length === targets.answer.items.length && max !== undefined &&
    Number.isSafeInteger(max) && max >= 0 && max <= 65535);
  // Some alphabets have gaps. Zero remains available for an empty cell.
  const allowed = choices && [0, ...choices.map(([n]) => Number(n))];
  const accepts = (n: number) => Number.isInteger(n) && n >= 0 && n <= max && (!allowed || allowed.includes(n));
  const project = (phase: 'check' | 'judge' | 'unique' | 'multiple', values: Value[]) =>
    algorithm<Value[]>({ inputLayer: { fixed, max, allowed, phase, values } });
  const categorical = layer === 'value' || (layer === 'shade' && max > 1);
  const directed = layer === 'line' && max === 2;
  return { layer, fixed, max, choices, accepts, categorical, directed, project, targets: targets.answer };
}

export function answerEntry({ layer, categorical, directed }: CheckedLayer, target: Target, value: number): Entry {
  const color = '#1155aa', cellId = target.id;
  if (categorical) return { id: generateId('n'), layer: 'answer', cellId,
    position: 'center', value: String(value), size: 'large', color };
  if (layer === 'shade') return { id: generateId('s'), layer: 'answer', cellId,
    displayMode: value ? 'fill' : 'dot', color: value ? '#444444' : color };
  if (value && target.placement) {
    const line = stroke(target, 'answer');
    if (directed) {
      line.directed = 'midpoint';
      line.arrowDirection = value === 2 ? 'backward' : 'forward';
    }
    return line;
  }
  return { id: generateId('y'), cellId, layer: 'answer', pointType: 'edge',
    symbolType: value ? 'rule-exit' : 'cross', size: 'medium', rotation: 0, color };
}

export function readAnswer(layout: CheckedLayer, answer: PuzzleElements, mode: 'check' | 'judge') {
  const { fixed, layer, project, targets: { index, items } } = layout;
  const values: Value[] = Array(fixed.length).fill(null);
  const entries = new Map<number, Entry>();
  function put(slot: number | undefined, key: string, entry: Entry, value: number) {
    requireInput(slot !== undefined && entry.id === key && entry.layer === 'answer' &&
      values[slot] === null && Number.isSafeInteger(value));
    values[slot] = value;
    entries.set(slot, entry);
  }
  if (layout.categorical) {
    onlyMarks(answer, ['numbers']);
    for (const [key, n] of Object.entries(answer.numbers)) {
      requireInput(n.position === 'center' && !n.direction && n.angle == null && !n.candidates &&
        typeof n.value === 'string' && /^(0|[1-9][0-9]{0,4})$/.test(n.value));
      put(index.cell.get(n.cellId), key, n, Number(n.value));
    }
  } else if (layer === 'shade') {
    onlyMarks(answer, ['surfaces']);
    for (const [key, s] of Object.entries(answer.surfaces)) {
      requireInput(s.displayMode === 'fill' || s.displayMode === 'dot');
      put(index.cell.get(s.cellId), key, s, s.displayMode === 'fill' ? 1 : 0);
    }
  } else {
    onlyMarks(answer, ['symbols', 'lines']);
    for (const [key, line] of Object.entries(answer.lines)) {
      const at = lineSlot(layout.targets, line, layout.directed);
      const reverse = layout.directed && ((line.from === items[at].placement!.from) === (line.arrowDirection === 'backward'));
      put(at, key, line, reverse ? 2 : 1);
    }
    for (const [key, mark] of Object.entries(answer.symbols)) {
      const slot = index.edge.get(mark.cellId);
      requireInput(slot !== undefined && mark.pointType === 'edge' && mark.rotation === 0 && !mark.ruleClue &&
        (mark.symbolType === 'cross' || (items[slot].end !== undefined && mark.symbolType === 'rule-exit')));
      put(slot, key, mark, mark.symbolType === 'cross' ? 0 : 1);
    }
  }
  const resolved = project(mode, values);
  requireInput(resolved);
  return { state: { [layer]: resolved }, values, entries };
}

export function solution(layout: CheckedLayer, raw: unknown): SolveResult {
  const { layer, project, targets } = layout;
  if (!raw || typeof raw !== 'object' || 'error' in raw || !('status' in raw) || !('facts' in raw) ||
      !raw.facts || typeof raw.facts !== 'object' || Array.isArray(raw.facts))
    throw new InvalidSolution('Invalid solver response');
  const { status, facts } = raw;
  if (status === 'none' && !Object.keys(facts).length)
    return { success: false, status: 'unsolvable', solutionCount: 0 };
  const values = (facts as Record<string, unknown>)[layer];
  if ((status !== 'unique' && status !== 'multiple') || Object.keys(facts).length !== 1 ||
      !Object.hasOwn(facts, layer) || !Array.isArray(values) || values.length !== targets.items.length ||
      !Array.from(values).every(v => v === null || Number.isSafeInteger(v)))
    throw new InvalidSolution('Unexpected input layer');
  const marks = project(status, values);
  if (!marks) throw new InvalidSolution('Invalid or conflicting answer');
  const out = createEmptyElements();
  marks.forEach((n, slot) => {
    if (n === null || (layer === 'shade' && n === 0 && status === 'unique')) return;
    const entry = answerEntry(layout, targets.items[slot], n);
    if ('symbolType' in entry) out.symbols[entry.id] = entry;
    else if ('value' in entry) out.numbers[entry.id] = entry;
    else if ('style' in entry) out.lines[entry.id] = entry;
    else out.surfaces[entry.id] = entry;
  });
  return status === 'unique' ? { success: true, status: 'solved', solutionCount: 1, answer: out } :
    { success: false, status: 'multiple', partialAnswer: out };
}
