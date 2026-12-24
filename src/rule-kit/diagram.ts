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

/** A diagram is one board-level item. Reject extra fields so a restore
 * cannot drop marks that belong to a different diagram type. */
export function singlePanel(items: unknown[], fields: string[]) {
  const [item] = items;
  if (items.length !== 1 || !record(item, ['k', 'c', 'v', 't']) || item.k !== 'panel' ||
      item.v !== 0 || !Array.isArray(item.c) || item.c.length || typeof item.t !== 'string')
    throw Error('Expected one diagram');
  const panel: unknown = JSON.parse(item.t);
  if (!record(panel, fields)) throw Error('Invalid diagram fields');
  return panel;
}
