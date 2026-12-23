import { faceMesh, type FaceFormat } from '../constraints/helpers/faceMesh.js';
import { isPolygon, polygonBoards, polygonForGrid } from '../constraints/helpers/polygonBoards.js';
import { readRingInput } from '../constraints/helpers/runValues.js';
import type { CellSample } from './boardPlan.js';
import { shadeOrder } from './shadeOrder.js';
import { areaHints, areaItems } from './areaLabels.js';

const keys = new Set(['topo', 'h', 'w', 'size', 'm', 'items', 'params', 'clues', 'lv']);
const polygonKeys = new Set([...keys, 'poly', 'adj']);
const paintableKeys = new Set([...polygonKeys, 'pc']);
const empty = (list: unknown) => Array.isArray(list) && list.length === 0;

function matchesRow(input: unknown, expected: readonly number[]) {
  return Array.isArray(input) && input.length === expected.length && expected.every((v, i) => input[i] === v);
}

// The collection describes both fixed dots and line segments in
// row/column order. Rebuild them from the validated geometry.
function decorations({ markers, bridges }: ReturnType<typeof polygonBoards>[number]) {
  if (markers.length) return markers.map(([x, y]) => ({ k: 'node', c: [y, x], v: 0, t: '·' }));
  return bridges.flatMap(({ path }) => path.slice(1).map(([x, y], i) =>
    ({ k: 'cut', c: [path[i][1], path[i][0], y, x], v: 0 })));
}

function storageSize(format: FaceFormat, data: Record<string, unknown>) {
  const { h, w, size, topo, adj, poly, items } = data;
  if (!isPolygon(format)) {
    if (topo !== 'hex' || typeof h !== 'number' || typeof w !== 'number' || !empty(items)) throw Error('Unexpected hex data');
    return { h, w };
  }
  const diagram = polygonBoards(format).find(board => board.size === size && board.h === h && board.w === w);
  if (!diagram || topo !== 'poly' || !Array.isArray(poly) || !Array.isArray(adj) ||
      poly.length !== diagram.faces.length || adj.length !== diagram.adj.length ||
      !diagram.adj.every((row, i) => matchesRow(adj[i], row)) ||
      !diagram.faces.every(({ points }, i) => Array.isArray(poly[i]) && poly[i].length === points.length &&
        points.every((point, j) => matchesRow(poly[i][j], point)))) throw Error('Unexpected polygon data');
  if (format === 'subdivided-squares') return { h: diagram.side, w: diagram.side };
  const fixed = decorations(diagram);
  if (!Array.isArray(items) || items.length !== fixed.length || !fixed.every((want, i) => {
    const item = items[i];
    return item?.k === want.k && item.v === want.v && matchesRow(item.c, want.c) &&
      Object.keys(item).length === Object.keys(want).length && (!('t' in want) || item.t === want.t);
  })) throw Error('Unexpected fixed drawing');
  return { h: diagram.side, w: diagram.side };
}

function runs(format: FaceFormat, text: string) {
  const values = readRingInput(text, format);
  if (!values || values.join(',') !== text || !values.every(Number.isFinite)) throw Error('Invalid perimeter clue');
  return values as number[];
}

export function faceSample(format: FaceFormat, input: unknown): CellSample {
  const fields = format === 'rhombuses' ? paintableKeys : isPolygon(format) ? polygonKeys : keys;
  if (!input || typeof input !== 'object' || Object.keys(input).some(key => !fields.has(key)))
    throw Error('Unknown face layout');
  const { size, clues, params, m, lv, items, pc } = input as Record<string, unknown>;
  if (format === 'rhombuses' && pc !== 1 && pc !== true) throw Error('Missing paintable clue flag');
  const { h, w } = storageSize(format, input as Record<string, unknown>);
  if (m !== 'shade' ||
      !Array.isArray(clues) || !empty(params) || (lv !== undefined && !Number.isInteger(lv)))
    throw Error('Unexpected face data');
  const mesh = faceMesh(format, h, w);
  if (size !== mesh.size) throw Error('Wrong mesh size');
  const cells = Array<string | null>(h * w).fill('unused');
  for (const slot of mesh.slots) cells[slot] = null;
  if (format === 'subdivided-squares') {
    for (const [index, text] of areaHints(mesh.faces, items)) cells[mesh.slots[index]] = 'seq:' + text;
  }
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
  const { slots, size, active, faces } = faceMesh(format, h, w);
  if (cells.length !== h * w || Array.from(cells).some((value, i) => !active.has(i) && value !== 'unused'))
    throw Error('Unexpected mark outside mesh');
  const clues: [number, number[]][] = [];
  const areas = new Map<number, string>();
  for (const [index, slot] of slots.entries()) {
    const mark = cells[slot];
    if (mark === null) continue;
    if (typeof mark !== 'string' || !mark.startsWith('seq:')) throw Error('Invalid mesh hint');
    const values = runs(format, mark.slice(4));
    if (format === 'subdivided-squares' && values.some(n => !Number.isInteger(n)))
      areas.set(index, values.join(','));
    else clues.push([index, values]);
  }
  const { state, result } = shadeOrder(h * w, slots);
  const diagram = isPolygon(format) && polygonForGrid(format, h, w);
  const shape = diagram ? { topo: 'poly', h: diagram.h, w: diagram.w,
    poly: diagram.faces.map(face => face.points), adj: diagram.adj } : { topo: 'hex', h, w };
  const items = format === 'subdivided-squares' ? areaItems(faces, areas) : diagram ? decorations(diagram) : [];
  return { puzzle: { ...shape, size, m: 'shade', clues, items, params: [] }, state, result };
}
