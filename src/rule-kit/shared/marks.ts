import { createEmptyElements } from '../../store/slices/elements/state';
import type { LineElement, PuzzleElements, SymbolElement } from '../../types';
import { generateId } from '../../utils/idGenerator';
import { samePair } from '../../utils/endpointPairs';
import { onlyMarks } from '../boardInput';
import {
  acceptedBoard, inputSizes, locations, type Fields, type InputBoard, type InputModule, type InputProfile,
  type ClueMark, type InputSettings, type Location,
} from './profile';
import type { InputTargets, Target } from './targets';

export function requireInput(valid: unknown): asserts valid {
  if (!valid) throw Error('Invalid or unresolved board mark');
}

function slotOf(targets: InputTargets['answer'], point: SymbolElement) {
  const kind = point.pointType;
  requireInput(kind && Object.hasOwn(targets.index, kind));
  const slot = targets.index[kind].get(point.cellId);
  requireInput(slot !== undefined && point.rotation === 0);
  return slot;
}
export function lineSlot(targets: InputTargets['answer'], line: LineElement, directed = false) {
  const slot = line.edgeId === undefined ? undefined : targets.index.edge.get(line.edgeId);
  const p = slot === undefined ? undefined : targets.items[slot]?.placement;
  requireInput(slot !== undefined && p && (directed
    ? line.directed === 'midpoint' && (line.arrowDirection === 'forward' || line.arrowDirection === 'backward')
    : !line.directed && !line.arrowDirection) && !line.isFree && line.boundaryClue === undefined &&
    line.style === 'solid' && line.lineTarget === p.lineTarget && line.fromType === p.fromType &&
    line.toType === p.toType && samePair([p.from, p.to], [line.from!, line.to!]));
  return slot;
}

export function stroke(target: Target, layer: 'problem' | 'answer'): LineElement {
  requireInput(target.placement);
  return { id: generateId('l'), ...target.placement, style: 'solid', thickness: 'normal',
    layer, color: layer === 'problem' ? '#222222' : '#1155aa' };
}

export function clue(target: Target, field: ClueMark['field'], value: ClueMark['value']): SymbolElement {
  return { id: generateId('y'), cellId: target.id, pointType: target.kind, symbolType: 'rule-clue',
    ruleClue: { field, value }, size: 'medium', rotation: 0, layer: 'problem', color: '#222222' };
}

export function settingsFor(data: InputBoard, spec: InputProfile): InputSettings {
  const values: Fields = {};
  for (const key of spec.fields ?? []) {
    const value = data[key];
    if (value !== undefined) values[key] = structuredClone(value as Fields[string]);
  }
  const arrays = locations.filter((k): k is InputSettings['arrays'][number] => k !== 'cells' && data[k] !== undefined);
  const corners = data.outside && data.outside.length > 2 * (data.h + data.w);
  return { arrays, values, ...(corners && { corners: true }) };
}

export function problemMarks(mapping: InputTargets, spec: InputProfile, data: InputBoard) {
  const out = createEmptyElements();
  out.ruleParameters = { inputs: settingsFor(data, spec) };
  for (const field of locations) data[field]?.forEach((value, i) => {
    if (value === null || (field === 'borders' && !value)) return;
    const target = mapping.problem[field].items[i];
    requireInput(target);
    if (field === 'borders') {
      const line = stroke(target, 'problem');
      out.lines[line.id] = line;
    } else {
      const symbol = clue(target, field, value);
      out.symbols[symbol.id] = symbol;
    }
  });
  return out;
}

export function readProblem(mapping: InputTargets, spec: InputProfile, api: InputModule, problem: PuzzleElements) {
  onlyMarks(problem, ['lines', 'symbols', 'ruleParameters']);
  const settings = problem.ruleParameters?.inputs;
  requireInput(settings && Object.keys(problem.ruleParameters!).length === 1 &&
    Object.keys(settings).every(key => ['arrays', 'values', 'corners'].includes(key)) &&
    Array.isArray(settings.arrays) && new Set(settings.arrays).size === settings.arrays.length &&
    settings.values && typeof settings.values === 'object' && !Array.isArray(settings.values) &&
    Object.keys(settings.values).every(k => spec.fields?.includes(k)) &&
    (settings.corners === undefined || (settings.corners === true && spec.corners && settings.arrays.includes('outside'))));
  const { h, w } = mapping;
  const data: InputBoard = { h, w, cells: Array(h * w).fill(null), ...settings.values };
  const sizes = inputSizes(spec, h, w);
  for (const name of settings.arrays) {
    requireInput(typeof name === 'string' && Object.hasOwn(sizes, name) && (name as string) !== 'cells');
    const n = sizes[name];
    requireInput(n !== undefined);
    const corners = name === 'outside' && spec.corners && !settings.corners;
    data[name] = Array(corners ? n - 4 : n).fill(name === 'borders' ? 0 : null);
  }
  const refs = Object.fromEntries(locations.map(k => [k, new Map()])) as Record<Location, Map<number, SymbolElement | LineElement>>;
  for (const [key, symbol] of Object.entries(problem.symbols)) {
    requireInput(symbol.id === key && symbol.layer === 'problem' && symbol.symbolType === 'rule-clue' && symbol.ruleClue);
    const { field, value } = symbol.ruleClue;
    requireInput(typeof field === 'string' && Object.hasOwn(refs, field) && (field as string) !== 'borders' &&
      Object.keys(symbol.ruleClue).length === 2 && (typeof value === 'string' || typeof value === 'number'));
    const slot = slotOf(mapping.problem[field], symbol);
    const items = data[field];
    requireInput(items && items[slot] === null);
    items[slot] = value;
    refs[field].set(slot, symbol);
  }
  for (const [key, line] of Object.entries(problem.lines)) {
    const slot = lineSlot(mapping.problem.borders, line);
    requireInput(line.id === key && line.layer === 'problem' && data.borders && data.borders[slot] === 0);
    data.borders[slot] = 1;
    refs.borders.set(slot, line);
  }
  const board = acceptedBoard(api, spec, data);
  return { board, data, refs };
}

export function blankInput(api: InputModule, spec: InputProfile, h: number, w: number) {
  const { genre, ...data } = api.fresh(spec.genre, h, w);
  requireInput(genre === spec.genre);
  return data;
}
