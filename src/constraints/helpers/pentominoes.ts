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

export type Pentomino = keyof typeof pentominoes;
export const isPentomino = (name: unknown): name is Pentomino =>
  typeof name === 'string' && Object.hasOwn(pentominoes, name);

export function referenceShape(name: Pentomino) {
  const rows = pentominoes[name];
  const black = rows.flatMap((row, y) =>
    [...row].flatMap((value, x) => value === '#' ? [[y, x]] : []));
  return { title: name, h: rows.length, w: rows[0].length, black, clues: [] };
}
