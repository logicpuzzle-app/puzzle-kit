import type { FixedPartition } from '../constraints/helpers/fixedPartition.js';
import type { RulePredicate } from './sets.js';

/** One Kit workspace, with a separate neighborhood and wall on each grid.
 * The collection measures one grid by its side and places all grids on
 * one line with a single-column gap. Only its wire format uses that gap. */
export interface GridGroup {
  readonly partition: FixedPartition;
  readonly sides: readonly number[];
}

const layouts = new Map([
  ['four-grids', { operator: 'four-boards', down: 2, across: 2, sides: [4] }],
]);

export function independentGrids(tools: string[], rules: RulePredicate[]): GridGroup | undefined {
  const board = rules.find(r => r.type === 'tapaBoard');
  if (board?.grid !== 'cells' || typeof board.geometry !== 'string' || Object.keys(board).length !== 3) return;
  const layout = layouts.get(board.geometry);
  if (!layout || tools.length !== 1 || tools[0] !== 'ring-runs' || rules.length !== 5) return;
  const simple = (type: string) => rules.some(r => r.type === type && Object.keys(r).length === 1);
  if (!simple('whiteClues') || !simple('ringRuns') ||
      !rules.some(r => r.type === 'noSquare' && r.color === 'black' && Object.keys(r).length === 2) ||
      !rules.some(r => r.type === 'placement' && r.operator === layout.operator && Object.keys(r).length === 2)) return;
  const { down, across, sides } = layout;
  return { partition: Object.freeze({ down, across }), sides: Object.freeze(sides) };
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
  function read(input: Record<string, unknown>) {
    const { pos: coords, clues, items, ...rest } = input;
    if (rest.topo !== frame.topo || rest.h !== side || rest.w !== frame.w || rest.size !== side ||
        !Array.isArray(coords) || coords.length !== pos.length ||
        !pos.every(([y, x], i) => Array.isArray(coords[i]) && coords[i].length === 2 && coords[i][0] === y && coords[i][1] === x) ||
        !Array.isArray(items) || items.length || !Array.isArray(clues))
      throw Error('Invalid grid layout');
    const marks = clues.map(c => {
      if (!Array.isArray(c) || c.length !== 2 || !Number.isInteger(c[0]) || local[c[0]] === undefined)
        throw Error('Invalid grid clue position');
      return [local[c[0]], c[1]];
    });
    return { ...rest, topo: 'square', size: h, h, w, clues: marks, items };
  }
  function write(marks: Clue[]) {
    const clues = marks.map(([slot, values]): Clue => [provider[slot], values]).sort(([a], [b]) => a - b);
    return { ...frame, clues, items: [], m: 'shade', params: [] };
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
  return { read, write, state, result };
}
