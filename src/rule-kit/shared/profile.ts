import { rectangularBounds, sizeIssue } from '../../constraints/helpers/boardBounds.js';
import { structuralKey, type Constraint } from '../sets.js';
import type { CellSample, ProgramBoardPlan } from '../boardPlan.js';
import { validField, type Drawing, type Figure } from './shapes.js';
import { isMovePattern, moves, type MovePattern } from './moves.js';
import { pointDomain, type PointDomain } from './pointDomain.js';
import { denseSegments, vertexSegments, type SegmentDomain } from './vertexSegments.js';
import { hexInput, hexLayout, hexSides, type HexLayout } from './hexLayout.js';
import { panelLayout, type PanelLayout } from './panels.js';
import { arcLayer } from './arcs.js';
import { triangleLayer } from './triangles.js';
import signatures from './profiles.json' with { type: 'json' };

export interface InputProfile {
  genre: string;
  operator: string;
  tools: string[];
  /** Kept for clients reading a single-output program. Use layers for all programs. */
  layer?: AnswerLayer;
  layers: AnswerLayer[];
  lineMode?: 'color' | 'directed' | 'branches' | 'bouba' | 'rgb';
  shadeChoices?: number;
  /** Vertex lines include the frame. Diagonals are marks, not extra board edges. */
  topology?: 'square-diagonal' | 'square-with-diagonal-links' | 'vertex' | 'pairs' | 'hexo' | 'hex-staggered' | 'triangle-four' | 'cell-arcs' | 'paired-square' | MovePattern;
  /** The installed layer enumerates pairs of lattice vertices, including non-edges. */
  vertexSegments?: boolean;
  /** The provider omits explicit negative marks on cells with clues. */
  clueDot?: boolean;
  fields?: string[];
  minimum?: Record<string, number | undefined>;
  rim?: boolean;
  diamond?: boolean;
  corners?: boolean;
}
export type Mark = string | number | null;
export type Location = 'cells' | 'secondCells' | 'borders' | 'edgeClues' | 'vertexClues' | 'outside' | 'triangleClues';
export type Parameter = string | number | boolean | string[] | number[];
export type Fields = Record<string, Parameter>;
export interface InputSettings {
  /** Optional arrays can be missing or present and empty in the provider format. */
  arrays: Exclude<Location, 'cells'>[];
  corners?: true;
  values: Fields;
  figures?: Drawing[];
  growth?: true;
}
export interface ClueMark {
  field: Exclude<Location, 'borders'>;
  value: string | number;
}

export interface InputBoard {
  h: number;
  w: number;
  cells: Mark[];
  secondCells?: Mark[];
  borders?: number[];
  edgeClues?: Mark[];
  vertexClues?: Mark[];
  triangleClues?: Mark[];
  outside?: Mark[];
  figures?: Figure[];
  growthArrows?: number[][];
  [field: string]: Mark[] | Parameter | Figure[] | number[][] | undefined;
}
export type BoardWithGenre = InputBoard & { genre: string };
export type Palette = [string, string][];
export type AnswerLayer = 'line' | 'border' | 'shade' | 'value' | 'vertexLine' | 'vertexMark' | 'triangleShade' | 'cellArc';
export interface NumericInput {
  min: number;
  max?: number;
  format?: 'direction' | 'series' | 'depth' | 'paired';
  symbols?: string[];
  slots?: string[];
  slotMax?: number[];
}
export interface Vocabulary {
  valueMax?: (board: BoardWithGenre) => number;
  valueMin?: number;
  emptyValue?: boolean;
  zeroIsNumber?: boolean;
  rimLines?: boolean;
  diamondGrid?: boolean;
  lineClass?: unknown;
  rowShift?: unknown;
  activeCell?: (board: BoardWithGenre, slot: number) => boolean;
  pairEndpoint?: (clue: Mark) => boolean;
  givenLink?: unknown;
  linePairs?: unknown;
  drawLink?: unknown;
  vertexPairs?: unknown;
  vertexRun?: unknown;
  lineJunctions?: boolean;
  vertexMesh?: unknown;
  triangles?: boolean;
  paired?: boolean;
  vertexPiece?: unknown;
  fixed?: Partial<Record<AnswerLayer, unknown>>;
  answerMarks?: unknown;
  tools?: Partial<Record<AnswerLayer, Palette | ((board: BoardWithGenre) => Palette)>>;
  labels?: Record<string, string>;
  combineClue?: (prior: Mark, value: Mark, board: BoardWithGenre) => Mark;
  canPlace?: (board: BoardWithGenre, field: Location, index: number, value: Mark) => boolean;
  arrowDirections?: Record<string, { glyph: string; name: string }>;
  numberMax?: (board: BoardWithGenre) => number;
  arrowNumberMax?: number;
  editorNumberRange?: (tool: string, range: [number, number]) => [number, number] | undefined;
  editorValue?: (tool: string, field: (name: string) => {
    value: string; valueAsNumber: number; setCustomValidity: (reason: string) => void; reportValidity: () => boolean;
  }) => Mark | undefined;
}
export type Answers = Record<string, (number | null)[]>;

/** Supplied only by the trusted installation. Never looked up by a name, URL
 * or script from an imported catalog, draft or board file. */
export interface InputModule {
  revision: string;
  fresh(id: string, h: number, w: number): BoardWithGenre;
  profile(board: BoardWithGenre): unknown;
  initial(board: BoardWithGenre, layers: string[]): Answers;
  validPuzzle(board: BoardWithGenre, spec: object): boolean;
  genreOptions(id: string, board: BoardWithGenre): Vocabulary;
  numberInput(tool: string): NumericInput | null;
  toolValue(tool: string, n: number, direction: string, letter: string, fields: string[]): Mark;
  clueLabel(spec: { id: string }, tool: string, board: BoardWithGenre): string;
  markIcon(tool: string, id: string, board: BoardWithGenre): string;
  boardContent(board: BoardWithGenre, answers: Answers, cursor?: number, label?: undefined,
    trial?: { levels: Record<string, number[]> }): string;
  viewBox(board: BoardWithGenre): string;
  center(board: BoardWithGenre, slot: number, vertex?: boolean): [number, number];
  outsideSpaces(board: BoardWithGenre): { center: [number, number]; mid: [number, number] }[];
}

const functions: (keyof Omit<InputModule, 'revision'>)[] = [
  'fresh', 'profile', 'initial', 'validPuzzle', 'genreOptions', 'numberInput', 'toolValue',
  'clueLabel', 'markIcon', 'boardContent', 'viewBox', 'center', 'outsideSpaces',
];
export function installedInputs(module: unknown, revision: unknown): module is InputModule {
  const api = module as Partial<InputModule> | undefined;
  return typeof revision === 'string' && /^[a-f0-9]{64}$/.test(revision) &&
    api?.revision === revision && functions.every(name => typeof api[name] === 'function');
}

const profiles = new Map<string, InputProfile>(signatures.map(({ layer, layers, ...spec }) => {
  const names = layers ?? [layer];
  if (!names.every((name): name is AnswerLayer =>
    name === 'shade' || name === 'line' || name === 'value' || name === 'border' ||
    name === 'vertexLine' || name === 'vertexMark' || name === 'triangleShade' || name === 'cellArc') ||
      names.length < 1 || new Set(names).size !== names.length ||
      names.length > (names.includes('shade') ? 2 : 3))
    throw Error('Unsupported shared answer layers');
  const { lineMode, topology } = spec;
  if (hexInput(topology)) {
    const turtle = spec.genre === 'turtle-shell-loop';
    const shade = ['tawamurenga', 'pointing-at-the-crowd', 'slicy'].includes(spec.genre);
    const mode = spec.genre === 'rgb-loop' ? 'rgb' : spec.genre === 'bouba-kiki-loop' ? 'bouba' : undefined;
    if (spec.rim || spec.corners || spec.diamond || lineMode !== mode ||
        (topology === 'hex-staggered') !== (spec.genre === 'tawamurenga') ||
        names.join(',') !== (turtle ? 'vertexLine' : mode === 'rgb' ? 'shade,line' : shade ? 'shade' : spec.genre === 'honey-dozen' ? 'value' : 'line'))
      throw Error('Unsupported hexagonal layers');
  }
  if ((topology === 'paired-square') !== (spec.genre === 'tachiawase-block') ||
      topology === 'paired-square' && (names.join(',') !== 'border' || spec.corners || spec.rim || spec.diamond || lineMode))
    throw Error('Unsupported paired boards');
  if (names.includes('cellArc') !== (topology === 'cell-arcs') ||
      topology === 'cell-arcs' && (spec.genre !== 'bunnyhop' || names.length !== 1 ||
        spec.corners || spec.rim || spec.diamond || lineMode))
    throw Error('Unsupported arc profile');
  if (names.includes('triangleShade') !== (topology === 'triangle-four') ||
      topology === 'triangle-four' && (spec.genre !== 'ququ' || names.length !== 1 ||
        spec.corners || spec.rim || spec.diamond || lineMode))
    throw Error('Unsupported triangle profile');
  if (spec.vertexSegments && (topology !== 'vertex' || names.join(',') !== 'vertexLine' || lineMode || spec.diamond))
    throw Error('Unsupported vertex segments');
  const vertex = names.includes('vertexLine') || names.includes('vertexMark');
  if (topology === 'pairs' && (spec.rim || spec.corners || spec.diamond || lineMode ||
      (spec.genre === 'dream-sequence' ? names.join(',') !== 'shade,line' : names.join(',') !== 'line')))
    throw Error('Unsupported point layers');
  if (isMovePattern(topology) && (names.length !== 1 || names[0] !== (topology === 'octovertex' ? 'vertexLine' : 'line') ||
      spec.rim || spec.corners || spec.diamond || (topology === 'octovertex' && lineMode)))
    throw Error('Unsupported move layers');
  if (vertex !== (topology === 'vertex' || topology === 'octovertex' || spec.genre === 'turtle-shell-loop') || vertex && (names.length !== 1 || spec.rim || spec.corners) ||
      topology !== undefined && !hexInput(topology) && !isMovePattern(topology) && topology !== 'pairs' &&
        topology !== 'paired-square' && topology !== 'triangle-four' && topology !== 'cell-arcs' && topology !== 'vertex' && topology !== 'square-diagonal' && topology !== 'square-with-diagonal-links')
    throw Error('Unsupported shared input topology');
  if (lineMode !== undefined && lineMode !== 'branches' && !(hexInput(topology) && (lineMode === 'rgb' || lineMode === 'bouba')) && lineMode !== 'color' && lineMode !== 'directed')
    throw Error('Unknown line choices');
  if (lineMode !== undefined && !names.includes(lineMode === 'branches' ? 'vertexLine' : 'line'))
    throw Error('Unsupported line choices');
  const single = names.length === 1 ? { layer: names[0] } : {};
  return [spec.operator, { ...spec, ...single, layers: names, lineMode, topology }];
}));

// Only names in the installed tool vocabulary have these prefixes. Entity
// keys are opaque and are always resolved independently by inputTargets.
const locationsByTool = [
  ['edge-', 'edgeClues'], ['vertex-', 'vertexClues'], ['outside-', 'outside'],
] as const;

export function locationOf(tool: string, spec?: InputProfile): Location {
  if (spec?.topology === 'triangle-four') return 'triangleClues';
  if (tool === 'region') return 'borders';
  return locationsByTool.find(([prefix]) => tool.startsWith(prefix))?.[1] ?? 'cells';
}

export function sharedEditor(operator: string) {
  const entry = profiles.get(operator);
  if (!entry) return;
  const { tools } = entry;
  const profile: Record<string, string | string[] | true> = {};
  if (entry.topology) profile.topology = entry.topology;
  if (tools.includes('region')) profile.regions = true;
  if (entry.corners) profile.outsideCorners = true;
  for (const [prefix] of locationsByTool) {
    const name = prefix.slice(0, -1);
    const kinds = tools.filter(t => t.startsWith(prefix)).map(t => t.slice(prefix.length));
    if (kinds.length) profile[name + 'Clue'] = kinds;
  }
  return { tools, profile };
}

export function sharedProfile(constraints: readonly Constraint[]) {
  const relation = constraints.find(c => c.type === 'relation');
  const spec = relation && profiles.get(relation.operator);
  if (!spec || constraints.length !== spec.tools.length + spec.layers.length + 1 ||
      !spec.layers.every(layer => constraints.some(c => c.type === 'output' && c.layer === layer)) ||
      !spec.tools.every(t => constraints.some(c => c.type === 'tool' && c.tool === t))) return;
  return spec;
}

export const locations = ['cells', 'secondCells', 'borders', 'edgeClues', 'vertexClues', 'outside', 'triangleClues'] as const;
export function inputSizes(spec: InputProfile, h: number, w: number) {
  const profile = sharedEditor(spec.operator)!.profile;
  const edges = hexSides(spec, h, w)?.length ?? h * (w - 1) + w * (h - 1);
  return {
    secondCells: spec.topology === 'paired-square' ? h * w : undefined,
    cells: h * w, borders: profile.regions ? edges : undefined,
    edgeClues: profile.edgeClue ? edges : undefined,
    triangleClues: spec.topology === 'triangle-four' ? 4 * h * w : undefined,
    vertexClues: profile.vertexClue ? (h + 1) * (w + 1) : undefined,
    outside: profile.outsideClue ? 2 * (h + w) + (spec.corners ? 4 : 0) : undefined,
  };
}

function token(v: unknown) {
  return v === null || (Number.isSafeInteger(v) && (v as number) >= -2147483648 && (v as number) <= 2147483647) ||
    typeof v === 'string' && v.length > 0 && v.length <= 128 && !/[<>&"']/u.test(v) && [...v].every(c => c.charCodeAt(0) >= 32);
}
function parameter(v: unknown) {
  if (Array.isArray(v)) return v.length <= 2500 &&
    Array.from(v).every(x => (typeof x === 'number' || typeof x === 'string') && typeof x === typeof v[0] && token(x));
  return typeof v === 'boolean' || v !== null && token(v);
}
// Doppelblock has two black cells in every row and column, even at size 2.
const doppelBounds = {
  ...rectangularBounds, minSide: 2,
  squareSides: Array.from({ length: rectangularBounds.maxSide - 1 }, (_, i) => i + 2),
};
// Every cell is an endpoint in Tectonic Squares, including unused cells.
// Other point puzzles can be sparse even on large boards.
const allPointsBounds = { ...rectangularBounds, maxArea: 256 };
// Up to 256 lattice points, including the frame, even at the widest supported aspect ratio.
const allVerticesBounds = { ...rectangularBounds, maxArea: 196 };
function inputBounds(spec: InputProfile) {
  if (spec.vertexSegments && denseSegments(spec.genre)) return allVerticesBounds;
  if (spec.genre === 'tectonic-squares') return allPointsBounds;
  return spec.genre === 'doppelblock' ? doppelBounds : rectangularBounds;
}

export function boardData(spec: InputProfile, raw: unknown): InputBoard | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
  const board = raw as InputBoard;
  const { h, w, cells } = board;
  if (sizeIssue(inputBounds(spec), h, w) || !Array.isArray(cells)) return;
  const sizes = inputSizes(spec, h, w);
  for (const [k, v] of Object.entries(board)) {
    if (k === 'h' || k === 'w') continue;
    if (!Object.hasOwn(sizes, k)) {
      if (spec.genre === 'la-paz' && k === 'shape' && v !== 'liar') return;
      if (!spec.fields?.includes(k) || !(validField(spec.genre, k, v, h, w) ?? parameter(v))) return;
      continue;
    }
    const n = sizes[k as Location];
    if (n === undefined || !Array.isArray(v) ||
        (v.length !== n && !(k === 'outside' && spec.corners && v.length === n - 4))) return;
    if (!Array.from<unknown>(v).every(k === 'borders' ? x => x === 0 || x === 1 : token)) return;
  }
  return board;
}

export function acceptedBoard(api: InputModule, spec: InputProfile, raw: unknown): BoardWithGenre {
  const data = boardData(spec, raw);
  if (!data) throw Error('Invalid input fields');
  const board = { ...data, genre: spec.genre };
  const descriptor = { id: spec.genre, tools: spec.tools, layers: spec.layers, variants: [] };
  const options = api.genreOptions(spec.genre, board);
  if (structuralKey(api.profile(board)) !== structuralKey(sharedEditor(spec.operator)!.profile) ||
      !!options.paired !== (spec.topology === 'paired-square') ||
      !!options.rimLines !== !!spec.rim || !!options.diamondGrid !== !!spec.diamond ||
      (spec.genre === 'nikuzuke' && typeof options.canPlace !== 'function') ||
      (spec.genre === 'kin-kon-kan' && typeof options.editorValue !== 'function') ||
      !api.validPuzzle(board, descriptor))
    throw Error('Invalid board for installed inputs');
  if (spec.genre === 'turtle-shell-loop' && board.edgeClues?.some(n =>
    n !== null && (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 6)))
    throw Error('Invalid count on a hexagon side');
  // Vertex runs, arbitrary endpoints and custom meshes use a different
  // projection. Equal layer lengths alone do not establish compatibility.
  if (spec.topology === 'octovertex' && (options.lineJunctions !== true ||
      (spec.genre === 'shape-grid') !== (typeof options.fixed?.vertexLine === 'function') ||
      (spec.genre === 'subway' && typeof options.combineClue !== 'function')))
    throw Error('Incompatible diagonal vertex inputs');
  if (!spec.vertexSegments && (spec.topology === 'vertex' || spec.topology === 'octovertex') &&
      (options.vertexRun || options.vertexPairs || options.vertexMesh ||
      (spec.genre === 'mejilink' && typeof options.fixed?.vertexLine !== 'function') ||
      (spec.genre === 'diamond-chain' && typeof options.fixed?.vertexMark !== 'function') ||
      (spec.genre === 'line-of-sight' && typeof options.editorValue !== 'function') ||
      (['myopia', 'crosswall'].includes(spec.genre) && typeof options.combineClue !== 'function')))
    throw Error('Incompatible vertex inputs');
  const { canPlace } = options;
  if (canPlace) for (const field of locations) {
    if (field !== 'borders' && board[field]?.some((v, i) => v !== null && !canPlace(board, field, i, v)))
      throw Error('Invalid clue location');
  }
  return board;
}

// A two-valued line may encode a color or the direction along its edge.
// Require the installed drawing and codes to agree with the profile.
function compatiblePalette(spec: InputProfile, layer: AnswerLayer, options: Vocabulary, choices?: Palette) {
  if (spec.topology === 'cell-arcs') return layer === 'cellArc' && choices?.length === 4 &&
    choices.every(([code, label], i) => code === String(i + 1) && typeof label === 'string' && !!label.trim());
  if (spec.topology === 'triangle-four') return layer === 'triangleShade' &&
    choices?.length === 2 && choices[0][0] === '1' && choices[1][0] === '0' &&
    choices.every(([, label]) => typeof label === 'string' && !!label.trim());
  if (hexInput(spec.topology)) {
    if (layer === 'vertexLine') return spec.genre === 'turtle-shell-loop' && !choices;
    if (layer === 'value') return spec.genre === 'honey-dozen' && !choices;
    if (layer === 'shade') return !choices;
    if (layer !== 'line' || !!spec.lineMode !== (typeof options.lineClass === 'function')) return false;
    if (!spec.lineMode) return !choices;
    const codes = spec.lineMode === 'rgb' ? ['1', '2', '3', '0'] : ['1', '2', '0'];
    return choices?.length === codes.length && choices.every(([code, label], i) =>
      code === codes[i] && typeof label === 'string' && !!label.trim());
  }
  if (spec.topology === 'paired-square') return !choices && layer === 'border';
  if (spec.topology === 'pairs') return !choices && (layer === 'line' || layer === 'shade');
  if (spec.topology === 'octovertex')
    return layer === 'vertexLine' && !choices && options.lineClass === undefined && options.answerMarks === undefined;
  if (isMovePattern(spec.topology)) {
    if (layer !== 'line' || (spec.lineMode === 'color') !== (typeof options.lineClass === 'function') ||
        (spec.lineMode === 'directed' || spec.genre === 'starry-knights') !== (typeof options.answerMarks === 'function'))
      return false;
    if (!spec.lineMode) return !choices;
    const expected = ['1', '2', '0'];
    return choices?.length === expected.length &&
      choices.every(([code, label], i) => code === expected[i] && typeof label === 'string' && !!label.trim());
  }
  if (layer === 'line' && ((spec.lineMode === 'color') !== (typeof options.lineClass === 'function') ||
      (spec.lineMode === 'directed') !== (typeof options.answerMarks === 'function'))) return false;
  if (layer === 'value') {
    if (spec.layers.includes('shade')) return options.emptyValue === true && !options.zeroIsNumber && !choices;
    if (spec.genre !== 'pencils' && spec.genre !== 'fire-walk')
      return options.zeroIsNumber === true && !options.emptyValue && !choices;
    // The terminal point of a pencil has four orientations. On a fire
    // square there are two ways of joining the four edges. Zero is explicit.
    const size = spec.genre === 'pencils' ? 5 : 3;
    const codes = new Set(choices?.map(([code]) => code));
    return !options.zeroIsNumber && (spec.genre === 'pencils' ? options.emptyValue === true : options.valueMin === 0) &&
      choices?.length === size && codes.size === size &&
      choices.every(([, label], i) => codes.has(String(i)) && typeof label === 'string' && !!label.trim());
  }
  if (spec.topology === 'vertex') {
    if (layer === 'vertexLine' && !spec.lineMode) return !choices && options.lineClass === undefined;
    const codes = layer === 'vertexMark' ? ['1', '0'] : ['1', '2', '3', '0'];
    if (layer === 'vertexMark' ? typeof options.vertexPiece !== 'function' : typeof options.lineClass !== 'function')
      return false;
    return choices?.length === codes.length &&
      choices.every(([code, label], i) => code === codes[i] && typeof label === 'string' && !!label.trim());
  }
  if (spec.topology && layer === 'shade') {
    // Wagiri requires a slash in every cell. The other palettes have a
    // separate zero for no slash or mirror. Crossstitch also allows both.
    const codes = spec.genre === 'wagiri' ? ['1', '2'] : spec.genre === 'crossstitch' ?
      ['1', '2', '3', '0'] : ['1', '2', '0'];
    return codes.length === spec.shadeChoices && choices?.length === codes.length &&
      choices.every(([code, label], i) => code === codes[i] && typeof label === 'string' && !!label.trim());
  }
  const count = layer === 'shade' ? spec.shadeChoices : spec.lineMode && 3;
  if (!count) return !choices;
  const codes = new Set(choices?.map(([code]) => code));
  return choices?.length === count && codes.size === count &&
    choices.every(([, label], i) => codes.has(String(i)) && typeof label === 'string' && !!label.trim());
}

/** A matching declaration is insufficient if the installed layer no longer
 * lines up with the advertised edges, exits or cells. */
export function initialLayers(api: InputModule, spec: InputProfile, board: BoardWithGenre,
  projection?: { domain?: PointDomain; segments?: SegmentDomain; hex?: HexLayout; panels?: PanelLayout }) {
  const { h, w } = board;
  const options = api.genreOptions(spec.genre, board);
  const points = spec.topology === 'pairs' ? projection?.domain ?? pointDomain(board, options) : undefined;
  const strokes = spec.vertexSegments ? projection?.segments ?? vertexSegments(board, api, options) : undefined;
  const hex = hexInput(spec.topology) ? projection?.hex ?? hexLayout(board, api, options) : undefined;
  const panels = spec.topology === 'paired-square' ? projection?.panels ?? panelLayout(board, api, options) : undefined;
  const arcs = spec.topology === 'cell-arcs' ? arcLayer(board, api, options) : undefined;
  const triangles = spec.topology === 'triangle-four' ? triangleLayer(board, api, options) : undefined;
  const initial = api.initial(board, spec.layers);
  const strict = spec.layers.length > 1 || !!spec.topology;
  if (Object.keys(initial).length !== spec.layers.length) throw Error('Unexpected answer layers');
  return spec.layers.map(layer => {
    const expected = panels?.borders.map(() => null) ?? arcs ?? triangles ?? strokes?.fixed ?? (layer === 'vertexLine' ? hex?.vertexLine : layer === 'value' ? hex?.value :
      layer === 'line' ? hex?.line ?? points?.line : hex?.shade ?? points?.shade);
    const count = expected ? expected.length : isMovePattern(spec.topology) ? moves(spec.topology, h, w).length :
      layer === 'vertexMark' ? (h + 1) * (w + 1) :
      layer === 'vertexLine' ? (h + 1) * w + h * (w + 1) :
      layer === 'line' || layer === 'border'
      ? (h - 1) * w + h * (w - 1) + (spec.rim ? 2 * (h + w) : 0) : h * w;
    const fixed = initial[layer];
    const tools = options.tools?.[layer];
    const choices = typeof tools === 'function' ? tools(board) : tools;
    const max = layer === 'value' ? options.valueMax?.(board) : choices ? Math.max(...choices.map(([n]) => Number(n))) : 1;
    if (max === undefined || !Number.isSafeInteger(max) || max < 0 || max > 65535 ||
        !Object.hasOwn(initial, layer) || !Array.isArray(fixed) || fixed.length !== count ||
        ((points || strokes || hex || triangles || arcs || panels) && (!expected || fixed.some((v, i) => v !== expected[i]))) ||
        !Array.from(fixed).every(v => v === null || Number.isInteger(v) && v >= 0 && v <= (strict ? max : 65535)))
      throw Error('Incompatible answer layer');
    if (strict && (!compatiblePalette(spec, layer, options, choices) ||
        (spec.genre === 'honey-dozen' && max !== 9) ||
        (spec.genre === 'wagiri' && fixed.some(v => v === 0)) ||
        (layer === 'value' && choices && max !== choices.length - 1)))
      throw Error('Incompatible answer palette');
    return { layer, fixed, max, choices };
  });
}

export function sampleData(sample: CellSample): InputBoard {
  return { ...sample.inputFields, h: sample.h, w: sample.w, cells: sample.cells };
}

export function inputPlan(shared: InputProfile, raw?: unknown): ProgramBoardPlan | undefined {
  const { layers, operator } = shared;
  const plan = {
    shared, relation: operator, bounds: inputBounds(shared), region: shared.tools.includes('region'),
    outside: shared.tools.some(t => locationOf(t) === 'outside'), typedEdges: false, areaArrow: false,
    clusterSize: false, fixed: [], marks: [], vertices: [],
  };
  const data = boardData(shared, raw);
  let sample: CellSample | undefined;
  if (data) {
    const { h, w, cells, ...inputFields } = data;
    sample = { h, w, cells, inputFields };
  }
  // Shared programs use the complete layer list for editing and checking.
  // Report the primary tool to clients that only display one answer type.
  if (layers.includes('value')) return { ...plan, sample, answer: 'number',
    digits: { min: shared.genre === 'honey-dozen' ? 1 : 0, marks: [] } };
  if (layers.includes('cellArc')) return { ...plan, sample, answer: 'number',
    digits: { min: 1, max: 4, blockedBy: 'wall', marks: [] } };
  if (layers.includes('vertexMark')) return { ...plan, sample, answer: 'vertexMark' };
  const path = layers.find(layer => layer === 'line' || layer === 'border' || layer === 'vertexLine');
  if (path && path !== 'vertexLine' && layers.includes('shade')) return { ...plan, sample, answer: 'path', path, shade: true, edgeCrosses: true };
  if (path) return { ...plan, sample, answer: 'path', path, edgeCrosses: true };
  if (layers.includes('shade') || layers.includes('triangleShade')) return { ...plan, sample, answer: 'shade' };
}
