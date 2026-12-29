import { createEmptyElements } from '../../store/slices/elements/state';
import type { LineElement, PuzzleElements, SpecialElement, SymbolElement } from '../../types';
import { generateId, generateSpecialId } from '../../utils/idGenerator';
import { samePair } from '../../utils/endpointPairs';
import { onlyMarks } from '../boardInput';
import {
  acceptedBoard, inputSizes, locations, type Fields, type InputBoard, type InputModule, type InputProfile,
  type ClueMark, type InputSettings, type Location,
} from './profile';
import { decodeFigures, encodeFigures } from './shapes';
import type { InputTargets, Target, TargetTable } from './targets';

export function requireInput(valid: unknown): asserts valid {
  if (!valid) throw Error('Invalid or unresolved board mark');
}

function slotOf(targets: TargetTable, point: SymbolElement) {
  const kind = point.pointType;
  requireInput(kind && Object.hasOwn(targets.index, kind));
  const slot = targets.index[kind].get(point.cellId);
  requireInput(slot !== undefined && point.rotation === 0);
  return slot;
}
export const branches = [
  { name: 'yellow', ink: '#b67c05' }, { name: 'magenta', ink: '#bd347a' }, { name: 'cyan', ink: '#008ba9' },
] as const;
export function lineSlot(targets: TargetTable, line: LineElement, mode?: InputProfile['lineMode']) {
  const slot = line.edgeId === undefined ? undefined : targets.index.edge.get(line.edgeId);
  const p = slot === undefined ? undefined : targets.items[slot]?.placement;
  requireInput(line.ruleExcluded === undefined);
  requireInput(mode === 'branches' ? branches.some(b => b.name === line.ruleColor) :
    mode === 'color' ? line.ruleColor === 'red' || line.ruleColor === 'blue' : line.ruleColor === undefined);
  requireInput(slot !== undefined && p && (mode === 'directed'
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

function parameterField(key: string) {
  return key !== 'growthArrows' && key !== 'figures';
}

export function settingsFor(data: InputBoard, spec: InputProfile): InputSettings {
  const values: Fields = {};
  for (const key of spec.fields ?? []) {
    if (!parameterField(key)) continue;
    const value = data[key];
    if (value !== undefined) values[key] = structuredClone(value as Fields[string]);
  }
  const arrays = locations.filter((k): k is InputSettings['arrays'][number] => k !== 'cells' && data[k] !== undefined);
  const corners = data.outside && data.outside.length > 2 * (data.h + data.w);
  const settings: InputSettings = { arrays, values, ...(corners && { corners: true }) };
  if (data.figures !== undefined) {
    const figures = decodeFigures(data.figures);
    requireInput(figures);
    settings.figures = figures;
  }
  if (data.growthArrows !== undefined) settings.growth = true;
  return settings;
}

export function growthArrow(points: string[], growthOrder: number, existing: PuzzleElements['specials']): SpecialElement {
  let id = generateSpecialId();
  while (Object.hasOwn(existing, id)) id = generateSpecialId();
  return { id, type: 'arrow', layer: 'problem', points, color: '#cb6b2a', data: { growthOrder } };
}

// SpecialElement points are cell references. The normal board projection
// migrates them with the other clues, including for the Grid-only worker.
function growthPaths(mapping: InputTargets, specials: PuzzleElements['specials']) {
  const paths = new Map<number, number[]>();
  for (const [key, arrow] of Object.entries(specials)) {
    const order = arrow.data?.growthOrder;
    requireInput(arrow.id === key && arrow.type === 'arrow' && arrow.layer === 'problem' &&
      typeof order === 'number' && Number.isSafeInteger(order) && order >= 0 && !paths.has(order) &&
      Object.keys(arrow.data!).length === 1 && Array.isArray(arrow.points));
    paths.set(order, arrow.points.map(id => {
      const slot = mapping.problem.cells.index.cell.get(id);
      requireInput(slot !== undefined);
      return slot;
    }));
  }
  return [...paths.keys()].sort((a, b) => a - b).map(order => paths.get(order)!);
}

export function problemMarks(mapping: InputTargets, spec: InputProfile, data: InputBoard) {
  const out = createEmptyElements();
  out.ruleParameters = { inputs: settingsFor(data, spec) };
  data.growthArrows?.forEach((path, order) => {
    const arrow = growthArrow(path.map(slot => {
      const target = mapping.problem.cells.items[slot];
      requireInput(target?.kind === 'cell');
      return target.id;
    }), order, out.specials);
    out.specials[arrow.id] = arrow;
  });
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
  const settings = problem.ruleParameters?.inputs;
  requireInput(settings && Object.keys(problem.ruleParameters!).length === 1 &&
    Object.keys(settings).every(key => ['arrays', 'values', 'corners', 'growth', 'figures'].includes(key)) &&
    Array.isArray(settings.arrays) && new Set(settings.arrays).size === settings.arrays.length &&
    settings.values && typeof settings.values === 'object' && !Array.isArray(settings.values) &&
    Object.keys(settings.values).every(k => parameterField(k) && spec.fields?.includes(k)) &&
    (settings.corners === undefined || (settings.corners === true && spec.corners && settings.arrays.includes('outside'))));
  const { h, w } = mapping;
  const data: InputBoard = { h, w, cells: Array(h * w).fill(null), ...settings.values };
  if (settings.figures !== undefined) {
    requireInput(spec.fields?.includes('figures'));
    const figures = encodeFigures(settings.figures);
    requireInput(figures);
    data.figures = figures;
  }
  const allowed: (keyof PuzzleElements)[] = ['lines', 'symbols', 'ruleParameters'];
  if (settings.growth !== undefined) {
    requireInput(settings.growth === true && spec.fields?.includes('growthArrows'));
    allowed.push('specials');
    data.growthArrows = growthPaths(mapping, problem.specials);
  }
  onlyMarks(problem, allowed);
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
