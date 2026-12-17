/** Translate exact cell references using just this operation's
 * rectangular lattice. Keep group boundaries and traversal order. */
export function cellGroupSlots(rows: readonly (readonly string[])[], groups: readonly (readonly string[])[]) {
  const w = rows[0]?.length;
  const keys = rows.flat();
  const slots = new Map(keys.map((key, slot) => [key, slot]));
  if (!w || keys.length !== rows.length * w || slots.size !== keys.length ||
      rows.some(row => row.length !== w) || keys.some(key => typeof key !== 'string')) throw Error('Ambiguous board');
  return groups.map(group => Array.from(group, key => {
    const slot = slots.get(key);
    if (slot === undefined) throw Error('Unresolved cell');
    return slot;
  }));
}
