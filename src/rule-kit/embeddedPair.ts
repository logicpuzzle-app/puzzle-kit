import { pairWindows, stripPositions } from '../constraints/helpers/gridWindows.js';
import { readRingInput } from '../constraints/helpers/runValues.js';
import { shadeOrder } from './shadeOrder.js';

function order(h: number, w: number) {
  const windows = pairWindows(h, w);
  if (!windows.length) throw Error('Invalid panel size');
  const { local, pos } = stripPositions(windows, w);
  return { ...shadeOrder(h * w, local), local, pos };
}

function validateRuns(text: string) {
  const runs = readRingInput(text, 'inner-board-runs');
  if (!runs || runs.join(',') !== text) throw Error('Invalid digits for overlay');
  return runs;
}

export function embeddedSample(input: unknown) {
  const fields = ['topo', 'size', 'h', 'w', 'pos', 'clues', 'items', 'params', 'm', 'lv'];
  if (!input || typeof input !== 'object' || Object.keys(input).some(k => !fields.includes(k)))
    throw Error('Unknown field in grid pair');
  const { topo, size, h, w, pos, clues, items, params, m } = input as Record<string, unknown>;
  if (topo !== 'cells' || typeof h !== 'number' || typeof w !== 'number' || h !== size ||
      !Array.isArray(pos) || !Array.isArray(clues) || !Array.isArray(items) || items.length !== 1 ||
      !Array.isArray(params) || params.length || m !== 'shade') throw Error('Invalid grid pair');
  const { pos: coords, local, provider } = order(h, w);
  if (pos.length !== coords.length || !coords.every(([y, x], i) => Array.isArray(pos[i]) &&
      pos[i].length === 2 && pos[i][0] === y && pos[i][1] === x)) throw Error('Invalid panel coordinates');
  const cells: (string | null)[] = provider.map(i => i < 0 ? 'unused' : null);
  const background = Array<boolean>(h * w).fill(false);
  const item = items[0];
  if (!item || item.k !== 'grey' || !Array.isArray(item.c) || item.v !== 0 || Object.keys(item).length !== 3)
    throw Error('Missing overlay cell list');
  for (const i of item.c) {
    if (!Number.isInteger(i) || local[i] === undefined || background[local[i]]) throw Error('Invalid gray cell');
    background[local[i]] = true;
  }
  for (const entry of clues) {
    if (!Array.isArray(entry) || entry.length !== 2) throw Error('Invalid overlay clue');
    const [i, digits] = entry;
    if (!Number.isInteger(i) || !background[local[i]] || cells[local[i]] !== null ||
        !Array.isArray(digits) || !digits.every(d => Number.isInteger(d))) throw Error('Unexpected overlay clue');
    cells[local[i]] = 'seq:' + validateRuns(digits.join(',')).join(',');
  }
  return { h, w, cells, background };
}

export function embeddedLayout({ h, w, cells, background }: {
  h: number; w: number; cells: readonly unknown[]; background?: readonly boolean[];
}) {
  const { local, pos, provider, state, result } = order(h, w);
  if (cells.length !== h * w || background?.length !== cells.length ||
      provider.some((p, i) => p < 0 && (cells[i] !== 'unused' || background[i])))
    throw Error('Marks outside either panel');
  const c: number[] = [], clues: [number, number[]][] = [];
  for (const [i, slot] of local.entries()) {
    const value = cells[slot];
    if (background[slot]) c.push(i);
    if (value === null) continue;
    if (!background[slot] || typeof value !== 'string' || !value.startsWith('seq:'))
      throw Error('Expected a printed clue on a gray cell');
    const digits = validateRuns(value.slice(4));
    clues.push([i, digits.map(Number)]);
  }
  const puzzle = { topo: 'cells', size: h, h, w, pos, clues, items: [{ k: 'grey', c, v: 0 }], params: [], m: 'shade' };
  return { state, result, puzzle };
}
