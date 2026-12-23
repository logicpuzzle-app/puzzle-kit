import { faceMesh, type FaceFormat } from '../constraints/helpers/faceMesh.js';
import { readRingInput } from '../constraints/helpers/runValues.js';
import type { CellSample } from './boardPlan.js';
import { shadeOrder } from './shadeOrder.js';

const keys = new Set(['topo', 'h', 'w', 'size', 'm', 'items', 'params', 'clues', 'lv']);
const empty = (list: unknown) => Array.isArray(list) && list.length === 0;

function runs(format: FaceFormat, text: string) {
  const values = readRingInput(text, format);
  if (!values || values.join(',') !== text || !values.every(Number.isInteger)) throw Error('Invalid perimeter clue');
  return values as number[];
}

export function faceSample(format: FaceFormat, input: unknown): CellSample {
  if (!input || typeof input !== 'object' || Object.keys(input).some(key => !keys.has(key)))
    throw Error('Unknown face layout');
  const { h, w, size, topo, clues, items, params, m, lv } = input as Record<string, unknown>;
  if (typeof h !== 'number' || typeof w !== 'number' || topo !== 'hex' || m !== 'shade' ||
      !Array.isArray(clues) || !empty(items) || !empty(params) || (lv !== undefined && !Number.isInteger(lv)))
    throw Error('Unexpected face data');
  const mesh = faceMesh(format, h, w);
  if (size !== mesh.size) throw Error('Wrong mesh size');
  const cells = Array<string | null>(h * w).fill('unused');
  for (const slot of mesh.slots) cells[slot] = null;
  for (const clue of clues) {
    if (!Array.isArray(clue) || clue.length !== 2) throw Error('Malformed face clue');
    const [index, digits] = clue;
    if (!Number.isInteger(index) || cells[mesh.slots[index]] !== null ||
        !Array.isArray(digits) || !digits.every(Number.isInteger)) throw Error('Invalid clue site');
    const values = runs(format, digits.join(','));
    cells[mesh.slots[index]] = 'seq:' + values.join(',');
  }
  return { h, w, cells };
}

export function faceLayout(format: FaceFormat, { h, w, cells }: CellSample) {
  const { slots, size, active } = faceMesh(format, h, w);
  if (cells.length !== h * w || Array.from(cells).some((value, i) => !active.has(i) && value !== 'unused'))
    throw Error('Unexpected mark outside mesh');
  const clues: [number, number[]][] = [];
  for (const [index, slot] of slots.entries()) {
    const mark = cells[slot];
    if (mark === null) continue;
    if (typeof mark !== 'string' || !mark.startsWith('seq:')) throw Error('Invalid mesh hint');
    clues.push([index, runs(format, mark.slice(4))]);
  }
  const { state, result } = shadeOrder(h * w, slots);
  return { puzzle: { topo: 'hex', size, h, w, m: 'shade', clues, items: [], params: [] }, state, result };
}
