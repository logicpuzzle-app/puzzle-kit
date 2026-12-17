/** The exported rule module needs only a scoped lookup. Keep validator
 * and application types out of the package's declaration graph. */
interface GridLookup {
  readonly h: number;
  readonly w: number;
  readonly top: number;
  readonly left: number;
  readonly cells: ReadonlyMap<string, { row: number; col: number }>;
  cell(row: number, col: number): { id: string } | undefined;
}

export type GridTransfer = 'chain-copy' | 'cyclic-copy';
export function isGridTransfer(kind: unknown): kind is GridTransfer {
  return kind === 'chain-copy' || kind === 'cyclic-copy';
}

/** The four grids are read row by row. Coordinates are relative to the
 * playable area. A wire slot, cell reference and coordinate are distinct. */
function nextPosition(kind: GridTransfer, h: number, w: number, row: number, col: number) {
  if (h !== w || h < 2 || h % 2 || row < 0 || col < 0 || row >= h || col >= w) return;
  const side = h / 2;
  const grid = Math.floor(row / side) * 2 + Math.floor(col / side);
  if (grid === 3 && kind !== 'cyclic-copy') return;
  const next = (grid + 1) % 4;
  return [Math.floor(next / 2) * side + row % side, next % 2 * side + col % side] as const;
}

export function transferCell(board: GridLookup, kind: GridTransfer, id: string) {
  const source = board.cells.get(id);
  if (!source) return;
  const target = nextPosition(kind, board.h, board.w, source.row - board.top, source.col - board.left);
  return target && board.cell(...target);
}

/** The saved problem contains only sources. A target is derived, never
 * independently editable. The external collection checks both endpoints. */
export function transferPairs(kind: GridTransfer, h: number, w: number, mask: readonly boolean[]) {
  if (mask.length !== h * w) return;
  const pairs: [number, number][] = [];
  for (const [slot, marked] of mask.entries()) {
    if (typeof marked !== 'boolean') return;
    if (!marked) continue;
    const target = nextPosition(kind, h, w, Math.floor(slot / w), slot % w);
    if (!target) return;
    pairs.push([slot, target[0] * w + target[1]]);
  }
  return pairs;
}

export function withTargets(kind: unknown, h: number, w: number, mask?: boolean[]) {
  if (!isGridTransfer(kind)) return mask;
  if (!mask) throw Error('Missing grid markers');
  const pairs = transferPairs(kind, h, w, mask);
  if (!pairs) throw Error('Invalid next-grid clue');
  const both = mask.slice();
  for (const [, target] of pairs) both[target] = true;
  return both;
}
