/** The eleven free pentominoes without a solid 2×2 block. These are
 * the reference orientations used both by the palette and by the worker. */
export const pentominoes = {
  F: ['.##', '##.', '.#.'],
  I: ['#####'],
  L: ['#.', '#.', '#.', '##'],
  N: ['##..', '.###'],
  T: ['###', '.#.', '.#.'],
  U: ['#.#', '###'],
  V: ['#..', '#..', '###'],
  W: ['#..', '##.', '.##'],
  X: ['.#.', '###', '.#.'],
  Y: ['.#..', '####'],
  Z: ['##.', '.#.', '.##'],
} as const;

// P contains a solid 2×2 square, so only the white-cell stock can use it.
export const whitePieces = { ...pentominoes, P: ['##', '##', '#.'] } as const;
export type WhitePiece = keyof typeof whitePieces;
export const isWhitePiece = (name: unknown): name is WhitePiece =>
  typeof name === 'string' && Object.hasOwn(whitePieces, name);

export type Pentomino = keyof typeof pentominoes;
export const isPentomino = (name: unknown): name is Pentomino =>
  typeof name === 'string' && Object.hasOwn(pentominoes, name);

export function referenceShape(name: WhitePiece) {
  const rows = whitePieces[name];
  const black = rows.flatMap((row, y) =>
    [...row].flatMap((value, x) => value === '#' ? [[y, x]] : []));
  return { title: name, h: rows.length, w: rows[0].length, black, clues: [] };
}
