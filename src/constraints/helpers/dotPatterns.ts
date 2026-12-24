// Number the dots down the left column, then down the right column.
const patterns = {
  A: '1', B: '12', C: '14', D: '145', E: '15', F: '124', G: '1245', H: '125', I: '24', J: '245',
  K: '13', L: '123', M: '134', N: '1345', O: '135', P: '1234', Q: '12345', R: '1235', S: '234', T: '2345',
  U: '136', V: '1236', W: '2456', X: '1346', Y: '13456', Z: '1356',
} as const;

export const dotNames = Object.freeze(Object.keys(patterns));
export const dotBlock = Object.freeze({ blockRows: 3, blockCols: 2 });
export const dotSizes = Object.freeze([
  Object.freeze({ rows: 6, cols: 4 }), Object.freeze({ rows: 6, cols: 6 }), Object.freeze({ rows: 9, cols: 8 }),
]);

export function isDotName(value: unknown): value is keyof typeof patterns {
  return typeof value === 'string' && Object.hasOwn(patterns, value);
}

export function dotPattern(name: string) {
  if (!isDotName(name)) return;
  const points = Array.from(patterns[name], Number);
  const black = points.map((dot): [number, number] => [(dot - 1) % 3, Math.floor((dot - 1) / 3)]);
  return { h: dotBlock.blockRows, w: dotBlock.blockCols, black, points };
}
