import { algorithm } from '../../algorithms/runtime';
import type { SolveResult } from '../../solver/types';
import { createEmptyElements } from '../../store/slices/elements/state';
import type { LineElement, NumberElement, PuzzleElements, SurfaceElement, SymbolElement } from '../../types';
import { generateId } from '../../utils/idGenerator';
import { onlyMarks } from '../boardInput';
import { pathActions } from '../answerLayers';
import { InvalidSolution } from '../programResult';
import { initialLayers, type Answers, type BoardWithGenre, type InputModule, type InputProfile } from './profile';
import { hexBoard } from './hexLayout';
import { segmentBoard } from './vertexSegments';
import { pointBoard } from './pointDomain';
import { isMovePattern } from './moves';
import { moveEntry, readMove } from './moveEntries';
import { branches, lineSlot, requireInput, stroke } from './marks';
import { panelBoard } from './panels.js';
import { arcBoard } from './arcs.js';
import { triangleBoard, isTriangle } from './triangles.js';
import { targetSlot, type InputTargets, type Target } from './targets';

export type Entry = LineElement | NumberElement | SurfaceElement | SymbolElement;
type Value = number | null;
type Phase = 'check' | 'judge' | 'unique' | 'multiple';
type Layout = ReturnType<typeof checkedLayers>;
export type CheckedLayer = Layout['layers'][number];

export function checkedLayers(spec: InputProfile, api: InputModule, board: BoardWithGenre, targets: InputTargets) {
  const sharedEdges = spec.layers.includes('line') && spec.layers.includes('border');
  const layers = initialLayers(api, spec, board, targets).map(({ layer, fixed, max, choices }) => {
    const table = targets.answer(layer);
    requireInput(fixed.length === table.items.length);
    if (spec.topology === 'octovertex')
      requireInput(fixed.every((value, i) => value === (targets.frameSlots.has(i) ? 1 : null)));
    // Use the exact codes for diagonals. In particular, an absent entry
    // in Wagiri is null. A stored zero or a solved zero is invalid there.
    const codes = choices?.map(([n]) => Number(n));
    const allowed = spec.genre === 'honey-dozen' && layer === 'value' ? [1, 2, 3, 4, 5, 6, 7, 8, 9] :
      codes && !spec.topology ? [0, ...codes] : codes;
    const accepts = (n: number) => Number.isInteger(n) && n >= 0 && n <= max && (!allowed || allowed.includes(n));
    const categorical = layer === 'value' || layer === 'cellArc' || (layer === 'shade' && max > 1);
    const kind = table.parts ? 'cell' : table.pairKind ?? (layer === 'vertexMark' ? 'vertex' :
      layer === 'line' || layer === 'border' || layer === 'vertexLine' ? 'edge' : 'cell');
    const lineMode = layer === 'line' || layer === 'vertexLine' ? spec.lineMode : undefined;
    const fields: (keyof PuzzleElements)[] = table.parts ? ['symbols'] : table.pairs ? ['lines'] : categorical ? ['numbers'] : layer === 'shade' ? ['surfaces'] :
      layer === 'vertexMark' ? ['symbols'] : ['symbols', 'lines'];
    return { layer, kind, fields, fixed, max, allowed, choices, accepts, categorical, lineMode, sharedEdges, targets: table };
  });
  function project(phase: Phase, raw: Answers): Answers | null {
    const data = Object.fromEntries(layers.map(({ layer, fixed, max, allowed }) =>
      [layer, { fixed, max, allowed, phase, values: raw[layer] }]));
    if (spec.topology === 'paired-square') {
      const border = algorithm<Value[]>({ inputPanelLayer: { board: panelBoard(board), layer: data.border } });
      return border && { border };
    }
    if (spec.topology === 'cell-arcs') {
      const cellArc = algorithm<Value[]>({ inputArcLayer: { board: arcBoard(board), layer: data.cellArc } });
      return cellArc && { cellArc };
    }
    if (spec.topology === 'triangle-four') {
      const triangleShade = algorithm<Value[]>({ inputTriangleLayer: { board: triangleBoard(board), layer: data.triangleShade } });
      return triangleShade && { triangleShade };
    }
    if (targets.hex)
      return algorithm<Answers>({ inputHexLayers: { board: hexBoard(board), ...data } });
    if (spec.vertexSegments) {
      const vertexLine = algorithm<Value[]>({ inputSegmentLayer: { board: segmentBoard(board), layer: data.vertexLine } });
      return vertexLine && { vertexLine };
    }
    if (spec.topology === 'pairs')
      return algorithm<Answers>({ inputPointLayers: { board: pointBoard(board), ...data } });
    if (layers.length > 1) {
      const { h, w } = board;
      if (!Object.hasOwn(data, 'shade')) return algorithm<Answers>({ inputMixedEdges: { h, w, layers: data } });
      const pair = { h, w, ...data };
      if (Object.hasOwn(data, 'value')) return algorithm<Answers>({ inputShadeValue: pair });
      return algorithm<Answers>(Object.hasOwn(data, 'border') ? { inputShadeBorder: pair } : { inputShadeLine: pair });
    }
    const { layer } = layers[0];
    const result = algorithm<Value[]>(isMovePattern(spec.topology) ? {
      inputMoveLayer: { layout: { h: board.h, w: board.w, pattern: spec.topology }, layer: data[layer] },
    } : { inputLayer: data[layer] });
    return result && { [layer]: result };
  }
  return { layers, project };
}

export function answerEntry({ layer, categorical, lineMode, sharedEdges }: CheckedLayer, target: Target, value: number): Entry {
  const color = '#1155aa', cellId = target.id;
  if (layer === 'triangleShade') {
    const part = target.part;
    requireInput(isTriangle(part));
    return { id: generateId('y'), cellId, layer: 'answer', pointType: 'cell', ruleTriangle: part,
      symbolType: value ? 'rule-shade' : 'dot', size: 'medium', rotation: 0, color };
  }
  if (layer === 'vertexLine' && typeof target.part === 'string') {
    return { id: generateId('y'), cellId, layer: 'answer', pointType: 'cell', ruleChord: target.part,
      symbolType: value ? 'rule-chord' : 'cross', size: 'medium', rotation: 0, color };
  }
  if (target.peer !== undefined) return moveEntry(target, value, lineMode);
  if (categorical) return { id: generateId('n'), layer: 'answer', cellId,
    position: 'center', value: String(value), size: 'large', color };
  if (layer === 'shade') return { id: generateId('s'), layer: 'answer', cellId,
    displayMode: value ? 'fill' : 'dot', color: value ? '#444444' : color };
  if (layer === 'vertexMark') return { id: generateId('y'), cellId, layer: 'answer', pointType: 'vertex',
    symbolType: value ? 'rule-vertex' : 'cross', size: 'medium', rotation: 0, color };
  if (value && target.placement) {
    const line = stroke(target, 'answer');
    if (lineMode === 'color') {
      line.ruleColor = value === 2 ? 'blue' : 'red';
      line.color = value === 2 ? '#1155aa' : '#ba2836';
    }
    if (lineMode === 'branches') {
      const branch = branches[value - 1];
      requireInput(branch);
      line.ruleColor = branch.name;
      line.color = branch.ink;
    }
    if (lineMode === 'directed') {
      line.directed = 'midpoint';
      line.arrowDirection = value === 2 ? 'backward' : 'forward';
    }
    return line;
  }
  return { id: generateId('y'), cellId, layer: 'answer', pointType: 'edge',
    symbolType: value ? 'rule-exit' : 'cross', size: 'medium', rotation: 0, color,
    ...(target.panel && { rulePanel: target.panel }), ...(sharedEdges && { objectKey: layer }) };
}

function readLayer(layout: CheckedLayer, answer: PuzzleElements) {
  const { fixed, layer, targets: { index, items } } = layout;
  const values: Value[] = Array(fixed.length).fill(null);
  const entries = new Map<number, Entry>();
  function put(slot: number | undefined, key: string, entry: Entry, value: number) {
    requireInput(slot !== undefined && entry.id === key && entry.layer === 'answer' &&
      values[slot] === null && Number.isSafeInteger(value));
    values[slot] = value;
    entries.set(slot, entry);
  }
  if (layout.targets.parts) {
    for (const [key, mark] of Object.entries(answer.symbols)) {
      if (layout.layer === 'triangleShade') {
        requireInput(mark.pointType === 'cell' && mark.rotation === 0 && typeof mark.ruleTriangle === 'string' &&
          mark.ruleClue === undefined && mark.ruleChord === undefined && mark.objectKey === undefined &&
          (mark.symbolType === 'rule-shade' || mark.symbolType === 'dot'));
        const slot = targetSlot(layout.targets, { kind: 'cell', id: mark.cellId, part: mark.ruleTriangle });
        put(slot, key, mark, mark.symbolType === 'rule-shade' ? 1 : 0);
        continue;
      }
      requireInput(mark.ruleTriangle === undefined && mark.pointType === 'cell' && mark.rotation === 0 && typeof mark.ruleChord === 'string' &&
        mark.ruleClue === undefined && mark.objectKey === undefined &&
        (mark.symbolType === 'rule-chord' || mark.symbolType === 'cross'));
      const slot = targetSlot(layout.targets, { kind: 'cell', id: mark.cellId, part: mark.ruleChord });
      put(slot, key, mark, mark.symbolType === 'rule-chord' ? 1 : 0);
    }
  } else if (layout.targets.pairs) {
    for (const [key, line] of Object.entries(answer.lines)) {
      const { slot, value } = readMove(layout.targets, line, layout.lineMode);
      put(slot, key, line, value);
    }
  } else if (layout.categorical) {
    for (const [key, n] of Object.entries(answer.numbers)) {
      requireInput(n.position === 'center' && !n.direction && n.angle == null && !n.candidates &&
        typeof n.value === 'string' && /^(0|[1-9][0-9]{0,4})$/.test(n.value));
      put(index.cell.get(n.cellId), key, n, Number(n.value));
    }
  } else if (layer === 'shade') {
    for (const [key, s] of Object.entries(answer.surfaces)) {
      requireInput(s.displayMode === 'fill' || s.displayMode === 'dot');
      put(index.cell.get(s.cellId), key, s, s.displayMode === 'fill' ? 1 : 0);
    }
  } else if (layer === 'vertexMark') {
    for (const [key, mark] of Object.entries(answer.symbols)) {
      requireInput(mark.ruleTriangle === undefined && mark.ruleChord === undefined && mark.pointType === 'vertex' && mark.rotation === 0 && !mark.ruleClue &&
        mark.objectKey === undefined && !mark.directions && !mark.directionAngles &&
        (mark.symbolType === 'rule-vertex' || mark.symbolType === 'cross'));
      put(index.vertex.get(mark.cellId), key, mark, mark.symbolType === 'cross' ? 0 : 1);
    }
  } else {
    for (const [key, line] of Object.entries(answer.lines)) {
      if (layout.sharedEdges) {
        requireInput(layer === 'line' || layer === 'border');
        requireInput(line.lineTarget === 'cell' || line.lineTarget === 'edge');
        if (line.lineTarget !== pathActions[layer].target) continue;
      }
      const at = lineSlot(layout.targets, line, layout.lineMode);
      const reverse = layout.lineMode === 'directed' && ((line.from === items[at].placement!.from) === (line.arrowDirection === 'backward'));
      const code = layout.lineMode === 'branches' ? 1 + branches.findIndex(b => b.name === line.ruleColor) :
        reverse || line.ruleColor === 'blue' ? 2 : 1;
      put(at, key, line, code);
    }
    for (const [key, mark] of Object.entries(answer.symbols)) {
      requireInput(mark.ruleTriangle === undefined && mark.ruleChord === undefined);
      // A cross lacks endpoints. On a board with both kinds of edge
      // answer it must explicitly identify the mark it rules out.
      if (layout.sharedEdges) {
        requireInput(mark.objectKey === 'line' || mark.objectKey === 'border');
        if (mark.objectKey !== layer) continue;
      }
      const slot = targetSlot(layout.targets, { kind: 'edge', id: mark.cellId, panel: mark.rulePanel });
      if (layout.targets.byPanel) requireInput(mark.objectKey === undefined);
      requireInput(slot !== undefined && mark.pointType === 'edge' && mark.rotation === 0 && !mark.ruleClue &&
        (mark.symbolType === 'cross' || (items[slot].end !== undefined && mark.symbolType === 'rule-exit')));
      put(slot, key, mark, mark.symbolType === 'cross' ? 0 : 1);
    }
  }
  return { ...layout, values, entries };
}

export function readAnswer(layout: Layout, answer: PuzzleElements, mode: 'check' | 'judge') {
  onlyMarks(answer, layout.layers.flatMap(layer => layer.fields));
  if (!layout.layers.some(layer => layer.targets.byPanel)) {
    requireInput(Object.values(answer.lines).every(mark => mark.rulePanel === undefined) &&
      Object.values(answer.symbols).every(mark => mark.rulePanel === undefined));
  }
  const layers = layout.layers.map(layer => readLayer(layer, answer));
  const values = Object.fromEntries(layers.map(mark => [mark.layer, mark.values]));
  const state = layout.project(mode, values);
  requireInput(state);
  return { state, values, layers };
}

export function solution(layout: Layout, raw: unknown): SolveResult {
  const { layers, project } = layout;
  if (!raw || typeof raw !== 'object' || 'error' in raw || !('status' in raw) || !('facts' in raw) ||
      !raw.facts || typeof raw.facts !== 'object' || Array.isArray(raw.facts))
    throw new InvalidSolution('Invalid solver response');
  const { status, facts } = raw;
  if (status === 'none' && !Object.keys(facts).length)
    return { success: false, status: 'unsolvable', solutionCount: 0 };
  if ((status !== 'unique' && status !== 'multiple') || Object.keys(facts).length !== layers.length)
    throw new InvalidSolution('Unexpected input layers');
  const values = facts as Answers;
  for (const { layer, targets } of layers) {
    if (!Object.hasOwn(facts, layer) || !Array.isArray(values[layer]) || values[layer].length !== targets.items.length ||
        !Array.from(values[layer]).every(v => v === null || Number.isSafeInteger(v)))
      throw new InvalidSolution('Unexpected input layer');
  }
  const marks = project(status, values);
  if (!marks) throw new InvalidSolution('Invalid or conflicting answer');
  const out = createEmptyElements();
  for (const current of layers) {
    const { layer, targets } = current;
    marks[layer].forEach((n, slot) => {
      if (n === null || (layers.length === 1 && layer === 'shade' && n === 0 && status === 'unique')) return;
      const entry = answerEntry(current, targets.items[slot], n);
      if ('symbolType' in entry) out.symbols[entry.id] = entry;
      else if ('value' in entry) out.numbers[entry.id] = entry;
      else if ('style' in entry) out.lines[entry.id] = entry;
      else out.surfaces[entry.id] = entry;
    });
  }
  return status === 'unique' ? { success: true, status: 'solved', solutionCount: 1, answer: out } :
    { success: false, status: 'multiple', partialAnswer: out };
}
