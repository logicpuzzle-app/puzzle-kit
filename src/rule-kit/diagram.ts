/** The provider's diagrams index entries by row and column, regardless of
 * the kind of clue. They never carry cell identifiers from the editor. */
export function panelSlot(h: number, w: number, row: number, col: number) {
  if (Number.isInteger(row) && Number.isInteger(col) && row >= 0 && row < h && col >= 0 && col < w)
    return row * w + col;
}

export function record(value: unknown, keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}
