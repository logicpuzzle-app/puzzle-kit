import type { NumberSpec } from '../../constraints/helpers/numberSpec';
import type { ProgramProblem } from '../nativeProgram';
import type { InstalledProgram } from '../runtime';
import { programInput } from '../branchExamples';

/** Some providers attach the same relation reference to every sentence.
 * An anchor only narrows those references in the installed language. It
 * never selects a program or decides whether a rule was broken. */
export type Anchor = readonly [ja: string, en: string];
const country = ['枝分かれや交差', 'single loop through cell centres'] as const;
const lasso = ['長方形の輪', 'rectangular loops'] as const;
const detour = ['すべてのマスを一度', 'visits every cell once'] as const;
const tatami = ['畳一枚に数字', 'mat contains exactly one clue'] as const;
const photo = ['長方形の写真', 'rectangles, each with one number'] as const;
const makaro = ['部屋の白マス', 'using each once'] as const;
const arrows = ['矢印を一つだけ', 'one arrow in each room'] as const;
const bend = ['丸は曲がり角', 'A circle marks the bend'] as const;
const pieces = ['ぴったり重なる', 'pieces must match'] as const;
const outline = ['輪郭もぴったり', 'their rooms cell for cell'] as const;
const letters = ['文字がちょうど', 'one letter in each room'] as const;
const loop = ['すべての印を一度', 'visiting each mark once'] as const;

export const profiles = {
  country: {
    operator: 'room_tours::Kind::Country', layer: 'line',
    rules: { 'line-branch': country, 'line-end': country, 'no-loop': country, 'separate-lines': country,
      'room-visits': ['輪が通るマス数', 'cells used there'],
      'border-unvisited': ['少なくとも一方', 'either side of each room boundary'] },
  },
  lasso: {
    operator: 'measured_circuits::Kind::Lasso', layer: 'line',
    rules: { 'line-end': lasso, 'no-loop': lasso, 'line-cross': lasso, 'loop-shape': lasso,
      'room-visits': ['交差したマスも', 'distinct cells'] },
  },
  detour: {
    operator: 'room_tours::Kind::Detour', layer: 'line',
    rules: { 'line-branch': detour, 'line-required': detour, 'early-loop': detour,
      'room-bends': ['直角に曲がる', 'changes direction'] },
  },
  tatami: {
    operator: 'area_division::Division::Uso', layer: 'border',
    rules: { 'internal-border': tatami, 'mat-width': tatami, 'multiple-clues': tatami, 'missing-clue': tatami,
      'four-mats': ['四枚の畳', 'Four mats cannot meet'], 'mat-length': ['畳の実際の長さ', 'length of its mat'] },
  },
  photo: {
    operator: 'area_division::Division::Family', layer: 'border',
    rules: { 'internal-border': photo, 'multiple-clues': photo, 'missing-clue': photo, 'photo-count': photo, 'photo-shape': photo,
      'separated-circles': ['隣り合う丸', 'two circles that share'] },
  },
  chocolate: {
    operator: 'boundary_rooms::Division::Chocolate', layer: 'border',
    rules: { 'internal-border': pieces, 'unequal-parts': pieces, 'split-color': pieces, 'different-parts': pieces,
      'color-count': ['同じ色が部屋に', 'area of the piece'] },
  },
  digits: {
    operator: 'number_rooms::Numbers::Makaro', layer: 'value',
    rules: { 'room-repeat': makaro, 'adjacent-repeat': makaro, 'missing-digit': makaro,
      'arrow-maximum': ['他の数字すべて', 'strictly larger'] },
  },
  arrows: {
    operator: 'symbol_rooms::Symbols::Toichika', layer: 'value',
    rules: { 'multiple-arrows': arrows, 'missing-arrow': arrows, 'arrow-pair': arrows,
      'facing-rooms': ['辺を共有しては', 'must not share a side'],
      'undirected-arrow': ['向きが未指定', 'arrow with no direction'] },
  },
  bends: {
    operator: 'area_division::Division::Sashigane', layer: 'border',
    rules: { 'internal-border': ['幅1マスのL字', 'one-cell-wide Ls'], 'short-l': ['腕はどちらも', 'two arms'], 'invalid-l': ['幅1マスのL字', 'one-cell-wide Ls'],
      'two-corners': bend, 'arm-end': bend, 'bend-size': bend, 'wrong-bend': bend, 'arm-direction': bend },
  },
  letters: {
    operator: 'nikoji::Nikoji', layer: 'border',
    rules: { 'internal-border': letters, 'multiple-letters': letters, 'missing-letter': letters, 'letter-offset': outline, 'same-outline': outline },
  },
  slant: {
    operator: 'split_grid::Slant', layer: 'shade',
    rules: { 'diagonal-count': ['斜線の本数', 'numbered vertex'], 'diagonal-cycle': ['輪ができる', 'form a cycle'],
      'missing-diagonal': ['すべてのマスに', 'in every square'] },
  },
  triangles: {
    operator: 'split_grid::Shakashaka', layer: 'shade',
    rules: { 'triangle-count': ['三角が入るマスの数', 'adjacent cells containing a triangle'],
      'white-corner': ['白い部分をすべて長方形', 'white area must be a rectangle'],
      'missing-triangle': ['少なくとも一つ', 'one or more white cells'] },
  },
  angles: {
    operator: 'marked_polygons::Polygon::Angle', layer: 'vertexLine',
    rules: { 'skipped-mark': loop, 'crossing-segments': loop, 'vertex-branch': loop, 'vertex-end': loop, 'isolated-mark': loop,
      'wrong-angle': ['小さい方の角', 'smaller angle'] },
  },
} as const;

export type Kind = keyof typeof profiles;
export type LocalReason = { [K in Kind]: keyof typeof profiles[K]['rules'] }[Kind];
export type Pair = readonly [number, number];

/** External slots have meaning only within one check request. */
export interface Input {
  kind: Kind;
  puzzle: ProgramProblem;
  values: readonly (number | null)[];
  judge: boolean;
  numeric?: NumberSpec;
}

export interface Evidence {
  reason: LocalReason;
  cells: number[];
  vertices?: number[];
  cellSegments?: Pair[];
  vertexSegments?: Pair[];
}

export function relationProfile(program: InstalledProgram) {
  const { board, constraints, doc, collection, branch } = program;
  if (!board?.relation || branch || collection || doc.source !== 'native' || doc.solver?.constraints !== constraints) return;
  const kind = (Object.keys(profiles) as Kind[]).find(k => profiles[k].operator === board.relation);
  if (!kind) return;
  try {
    // Check the installed tool set, layer, relation and board plan together.
    if (!programInput(program).relationPlan) return;
  } catch { return; }
  const index = constraints.findIndex(c => c.type === 'relation' && c.operator === board.relation);
  if (index < 0) return;
  const { layer, rules } = profiles[kind];
  return { kind, layer, ref: '/constraints/' + index, rules: new Map<string, Anchor>(Object.entries(rules)) };
}
