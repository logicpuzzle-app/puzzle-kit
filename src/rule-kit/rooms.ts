import { cellGroupSlots } from '../constraints/helpers/cellGroupSlots.js';

// Room borders and most line solvers group neighbours by axis. A second
// wire format groups right and down neighbours by cell. Preserve every key.
export type AdjacencyOrder = 'axis' | 'cell';
export function orderedAdjacencies<T>(rows: readonly (readonly T[])[], order: AdjacencyOrder = 'axis'): [T, T][] {
  const pairs: [T, T][] = [];
  if (order === 'cell') {
    rows.forEach((row, r) => row.forEach((key, c) => {
      if (c + 1 < row.length) pairs.push([key, row[c+1]]);
      if (r + 1 < rows.length) pairs.push([key, rows[r+1][c]]);
    }));
    return pairs;
  }
  for (const row of rows) for (let c = 1; c < row.length; c++) pairs.push([row[c-1], row[c]]);
  for (let r = 1; r < rows.length; r++) rows[r].forEach((key, c) => pairs.push([rows[r-1][c], key]));
  return pairs;
}

// Only external sample slots live here. Actual board references are
// resolved by the chosen Grid or Topology before crossing this boundary.
export function slotRows(h: number, w: number) {
  return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => y * w + x));
}

export function slotPairs(h: number, w: number) {
  return orderedAdjacencies(slotRows(h, w));
}

export class IncompleteRoomBoundary extends Error {
  constructor() { super('Complete the region borders or remove loose segments.'); }
}

// Keep the portable rule library independent of the editor's lattice types.
interface RoomDigitBoard {
  readonly top: number;
  readonly left: number;
  readonly cells: ReadonlyMap<string, { row: number; col: number }>;
  cell(row: number, col: number): { id: string } | undefined;
}

/** An input error, before a solver request. Carry display coordinates only:
 * a projected Grid key must never be used to select a Topology cell. */
export class RoomDigitOverflow extends Error {
  readonly name = 'RoomDigitOverflow';
  readonly layer: 'problem' | 'answer';
  readonly values: { row: number; col: number; value: number; max: number };

  get messageKey() {
    return this.layer === 'problem' ? 'ruleDb.roomClueOverflow' : 'ruleDb.roomAnswerOverflow';
  }

  constructor(board: RoomDigitBoard, id: string, layer: 'problem' | 'answer', value: number, max: number) {
    super(layer === 'problem' ? 'Given exceeds its range' : 'Conflicting digit');
    const cell = board.cells.get(id);
    if (!cell || max < 1 || value <= max) throw Error('Invalid room digit');
    const row = cell.row - board.top, col = cell.col - board.left;
    if (board.cell(row, col)?.id !== id) throw Error('Unresolved room digit');
    this.layer = layer;
    this.values = { row: row + 1, col: col + 1, value, max };
  }
}

export function sampleRooms(h: number, w: number, borders?: readonly number[], requireClosed = false,
  excluded?: ReadonlySet<number>) {
  return sampleRoomGraph(h, w, borders, requireClosed, excluded).rooms;
}

/** Keep the adjacency and component labels of this one external sample
 * together. Excluded slots never belong to a room or support a path. */
export function sampleRoomGraph(h: number, w: number, borders?: readonly number[], requireClosed = false,
  excluded?: ReadonlySet<number>) {
  const pairs = slotPairs(h, w);
  if (!borders || borders.length !== pairs.length) throw Error('Missing room borders');
  const links: number[][] = Array.from({ length: h * w }, () => []);
  pairs.forEach(([a, b], i) => {
    if (borders[i] === 1) return;
    if (borders[i] !== 0) throw Error('Invalid room border');
    if (excluded?.has(a) || excluded?.has(b)) return;
    links[a].push(b);
    links[b].push(a);
  });
  const labels = Array<number>(links.length).fill(-1);
  const rooms: number[][] = [];
  for (let start = 0; start < links.length; start++) {
    if (labels[start] >= 0 || excluded?.has(start)) continue;
    const queue = [start];
    labels[start] = rooms.length;
    for (const cell of queue) for (const next of links[cell]) {
      if (labels[next] >= 0) continue;
      labels[next] = rooms.length;
      queue.push(next);
    }
    rooms.push([]);
  }
  // A region list cannot preserve a cut whose sides still communicate.
  if (requireClosed && pairs.some(([a, b], i) => borders[i] && labels[a] >= 0 && labels[a] === labels[b]))
    throw new IncompleteRoomBoundary();
  labels.forEach((label, slot) => { if (label >= 0) rooms[label].push(slot); });
  return { rooms, labels, links };
}

function roomLayout(h: number, w: number, rooms: readonly unknown[]) {
  const labels = Array<number>(h * w).fill(-1);
  for (const [label, cells] of rooms.entries()) {
    if (!Array.isArray(cells) || !cells.length) throw Error('Empty room');
    for (const slot of cells) {
      if (!Number.isInteger(slot) || labels[slot] !== -1) throw Error('Invalid or overlapping room slot');
      labels[slot] = label;
    }
  }
  const borders = slotPairs(h, w).map(([a, b]) => Number(labels[a] !== labels[b]));
  // No two different labels are connected. A higher component count
  // means that a single supplied label would be split on the Kit board.
  const groups = sampleRooms(h, w, borders).filter(c => labels[c[0]] !== -1);
  if (groups.length !== rooms.length) throw Error('Disconnected room');
  return { labels, borders, groups };
}

export function sampleBorders(h: number, w: number, rooms: readonly unknown[]) {
  const { labels, borders } = roomLayout(h, w, rooms);
  if (labels.includes(-1)) throw Error('Unassigned room slot');
  return borders;
}

/** Listed regions may leave cells outside. Keep each listed region intact,
 * including singletons, without turning the gaps into additional regions. */
export function sampleOutlines(h: number, w: number, rooms: readonly unknown[]) {
  return roomLayout(h, w, rooms).groups;
}

export function outlineSlots(rows: readonly (readonly string[])[], groups: readonly (readonly string[])[]) {
  return sampleOutlines(rows.length, rows[0]?.length, cellGroupSlots(rows, groups));
}
