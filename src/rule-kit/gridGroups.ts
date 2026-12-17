import { transferPairs, type GridTransfer } from '../constraints/helpers/gridTransfer.js';
import { boardLists } from '../constraints/helpers/boardLists.js';
import { readBackground } from './background.js';
import { whitePieceItem } from './pieceStock.js';
import { otherClue } from '../constraints/helpers/cluePairs.js';
import type { FixedPartition } from '../constraints/helpers/fixedPartition.js';
import type { RulePredicate } from './sets.js';

/** One Kit workspace, with a separate neighborhood and wall on each grid.
 * The collection measures one grid by its side and places all grids on
 * one line with a single-column gap. Only its wire format uses that gap. */
export interface GridGroup {
  readonly partition: FixedPartition;
  readonly sides: readonly number[];
  readonly sheets?: 'distribute-hints' | 'overlay-perforations';
  readonly list?: 'pairedPieces';
  readonly transfer?: GridTransfer;
  readonly countRows?: 'paired-rows';
  readonly shared?: 'paired-inversion' | 'distinct-neighborhoods';
}

type Layout = Omit<GridGroup, 'partition'> & FixedPartition & { operator: string };
const layouts = new Map<string, Layout>([
  ['twins', { operator: 'white-pentominoes', down: 1, across: 2, sides: boardLists.pairedPieces.sizes, list: 'pairedPieces' }],
  ['chain-grids', { operator: 'chain-copy', down: 2, across: 2, sides: [4, 5], transfer: 'chain-copy' }],
  ['cyclic-grids', { operator: 'cyclic-copy', down: 2, across: 2, sides: [4, 5], transfer: 'cyclic-copy' }],
  ['paired-grids', { operator: 'paired-rows', down: 1, across: 2, sides: [4, 6, 7], countRows: 'paired-rows' }],
  ['two-grids', { operator: 'paired-boards', down: 1, across: 2, sides: [3, 4], shared: 'distinct-neighborhoods' }],
  ['paired-shades', { operator: 'two-walls', down: 1, across: 2, sides: [4, 5], shared: 'paired-inversion' }],
  ['four-grids', { operator: 'four-boards', down: 2, across: 2, sides: [4] }],
]);

export function independentGrids(tools: string[], rules: RulePredicate[]): GridGroup | undefined {
  const board = rules.find(r => r.type === 'tapaBoard');
  if (board?.grid !== 'cells' || typeof board.geometry !== 'string' || Object.keys(board).length !== 3) return;
  if (board.geometry === 'split-four' || board.geometry === 'sheets') {
    const stacked = board.geometry === 'sheets';
    const sheets = stacked ? 'overlay-perforations' : 'distribute-hints';
    if (rules.length !== 3 || !rules.some(r => r.type === 'noSquare' && r.color === 'black' && Object.keys(r).length === 2) ||
        !rules.some(r => r.type === 'placement' && r.operator === sheets && Object.keys(r).length === 2) ||
        tools.length !== 2 || !tools.includes('tapa:panel') || !tools.includes(stacked ? 'tapa:label' : 'tapa:grey')) return;
    return { partition: Object.freeze({ down: 2, across: 2 }), sides: Object.freeze(stacked ? [4, 5] : [3, 4]), sheets };
  }
  const layout = layouts.get(board.geometry);
  if (!layout || rules.length !== 5 || !tools.includes('ring-runs')) return;
  const extra = layout.list ? ['tapa:grey', 'tapa:panel'] : layout.transfer ? ['tapa:grey', 'tapa:region'] : layout.countRows ? ['tapa:out'] : [];
  if (tools.length !== 1 + extra.length || extra.some(tool => !tools.includes(tool))) return;
  const simple = (type: string) => rules.some(r => r.type === type && Object.keys(r).length === 1);
  const reads = layout.shared
    ? rules.some(r => r.type === 'readClue' && r.operator === layout.shared && Object.keys(r).length === 2)
    : simple('ringRuns');
  if (!simple('whiteClues') || !reads ||
      !rules.some(r => r.type === 'noSquare' && r.color === 'black' && Object.keys(r).length === 2) ||
      !rules.some(r => r.type === 'placement' && r.operator === layout.operator && Object.keys(r).length === 2)) return;
  const { down, across, sides, shared, countRows, transfer, list } = layout;
  return { partition: Object.freeze({ down, across }), sides: Object.freeze(sides), shared, countRows, transfer, list };
}

export function stripSize({ partition }: GridGroup, side: number) {
  return (side + 1) * partition.down * partition.across - 1;
}

type Clue = [number, number[]];

/** Build both permutations from geometry. Neither positions in a saved
 * document nor cell references are offsets into a solver array. */
export function gridOrder(group: GridGroup, side: number) {
  if (!group.sides.includes(side)) throw Error('Unsupported grid size');
  const { down, across } = group.partition;
  const h = down * side, w = across * side;
  const pos: [number, number][] = [];
  const local: number[] = [], provider: number[] = [];
  for (let panel = 0; panel < down * across; panel++) {
    const top = Math.floor(panel / across) * side, left = (panel % across) * side;
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
      const slot = (top + y) * w + left + x;
      provider[slot] = pos.length;
      local.push(slot);
      pos.push([y, panel * (side + 1) + x]);
    }
  }
  const frame = { topo: 'cells', size: side, h: side, w: stripSize(group, side), pos };
  function transferredItems(kind: GridTransfer, mask?: readonly boolean[]) {
    const pairs = mask && transferPairs(kind, h, w, mask);
    if (!pairs) throw Error('Invalid grid transfer');
    return pairs.sort(([a], [b]) => provider[a] - provider[b]).flatMap(([a, b]) => [
      { k: 'grey', c: [provider[a]], v: 0 }, { k: 'region', c: [provider[b]], v: 0 },
    ]);
  }

  function transferredMask(kind: GridTransfer, items: unknown[]) {
    const sources = new Set<number>(), targets = new Set<number>();
    for (const item of items) {
      if (!item || typeof item !== 'object' || Object.keys(item).length !== 3 ||
          !('k' in item && 'v' in item && 'c' in item) || item.v !== 0 ||
          (item.k !== 'grey' && item.k !== 'region') || !Array.isArray(item.c) ||
          item.c.length !== 1 || !Number.isInteger(item.c[0]) || local[item.c[0]] === undefined)
        throw Error('Invalid transfer endpoint');
      const seen = item.k === 'grey' ? sources : targets;
      const slot = local[item.c[0]];
      if (seen.has(slot)) throw Error('Repeated transfer endpoint');
      seen.add(slot);
    }
    const pairs = transferPairs(kind, h, w, provider.map((_, i) => sources.has(i)));
    if (!pairs || pairs.length !== targets.size || pairs.some(([, t]) => !targets.has(t)))
      throw Error('Unexpected transfer target');
    return sources.size ? [{ k: 'grey', c: [...sources], v: 0 }] : [];
  }
  function reservedItems(items: unknown[]) {
    const pieces = [], sites = [];
    for (const item of items) {
      if (item && typeof item === 'object' && 'k' in item && item.k === 'panel') pieces.push(item);
      else sites.push(item);
    }
    const mask = readBackground(sites, h * w);
    const c = mask.flatMap((on, i) => on ? [local[i]] : []);
    return c.length ? [{ k: 'grey', v: 0, c }, ...pieces] : pieces;
  }
  function sharedStock(mask?: readonly boolean[], pieces?: readonly string[]) {
    if (!mask || mask.length !== h * w || !pieces) throw Error('Missing shared stock');
    const c = local.flatMap((slot, i) => mask[slot] ? [i] : []);
    const panels = pieces.map(whitePieceItem);
    return c.length ? [{ k: 'grey', v: 0, c }, ...panels] : panels;
  }
  function read(input: Record<string, unknown>) {
    const { pos: coords, clues, items, ...rest } = input;
    if (rest.topo !== frame.topo || rest.h !== side || rest.w !== frame.w || rest.size !== side ||
        !Array.isArray(coords) || coords.length !== pos.length ||
        !pos.every(([y, x], i) => Array.isArray(coords[i]) && coords[i].length === 2 && coords[i][0] === y && coords[i][1] === x) ||
        !Array.isArray(items) || (!group.sheets && !group.list && !group.countRows && !group.transfer && items.length) || !Array.isArray(clues))
      throw Error('Invalid grid layout');
    const marks = clues.flatMap(c => {
      if (!Array.isArray(c) || c.length !== 2 || !Number.isInteger(c[0]) || local[c[0]] === undefined)
        throw Error('Invalid grid clue position');
      const slot = local[c[0]];
      const mark = [slot, c[1]];
      if (!group.shared) return [mark];
      if (slot % w >= side) throw Error('Store shared clues only once on the left');
      const other = otherClue('adjacent-grids', h, w, Math.floor(slot / w), slot % w);
      if (!other) throw Error('Invalid paired grids');
      return [mark, [other[0] * w + other[1], c[1]]];
    });
    return { ...rest, topo: 'square', size: h, h, w, clues: marks,
      items: group.list || group.sheets === 'distribute-hints' ? reservedItems(items) : group.transfer ? transferredMask(group.transfer, items) : items };
  }
  function writeDiagrams(diagrams: unknown[], background?: readonly boolean[]) {
    if (group.sheets === 'overlay-perforations') {
      if (background) throw Error('Unexpected destinations');
      return { ...frame, clues: [], items: diagrams, m: 'shade', params: [] };
    }
    if (group.sheets !== 'distribute-hints' || diagrams.length !== 1 || background?.length !== local.length)
      throw Error('Missing distribution diagram or destinations');
    const targets = local.flatMap((slot, i) => background[slot] ? [{ k: 'grey', v: 0, c: [i] }] : []);
    return { ...frame, clues: [], items: [...diagrams, ...targets], m: 'shade', params: [] };
  }
  function write(marks: Clue[], background?: readonly boolean[], list?: readonly string[]) {
    // The board plan has already checked that both copies agree.
    const stored = group.shared ? marks.filter(([slot]) => slot % w < side) : marks;
    const clues = stored.map(([slot, values]): Clue => [provider[slot], values]).sort(([a], [b]) => a - b);
    const items = group.list ? sharedStock(background, list) :
      group.transfer ? transferredItems(group.transfer, background) : [];
    return { ...frame, clues, items, m: 'shade', params: [] };
  }
  function reorder(layer: unknown, order: number[]) {
    if (!layer || typeof layer !== 'object' || !('shade' in layer)) return layer;
    const values = layer.shade;
    if (!Array.isArray(values) || values.length !== order.length) throw Error('Unexpected grid answer size');
    return { ...layer, shade: order.map(i => values[i]) };
  }
  function state(value: unknown) { return reorder(value, local); }
  function result(value: unknown) {
    if (!value || typeof value !== 'object' || !('facts' in value)) return value;
    return { ...value, facts: reorder(value.facts, provider) };
  }
  return { read, write, writeDiagrams, state, result };
}
