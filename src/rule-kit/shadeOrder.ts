// The worker can pack independent boards in sequence or omit holes in
// a sparse board. The workspace keeps the complete rectangular layout.
export function shadeOrder(area: number, slots: readonly number[]) {
  const local = [...slots];
  const provider = Array<number>(area).fill(-1);
  for (const [i, slot] of local.entries()) {
    if (!Number.isInteger(slot) || provider[slot] !== -1) throw Error('Invalid shade position');
    provider[slot] = i;
  }
  if (!local.length) throw Error('Missing shade positions');

  function reorder(layer: unknown, intoBoard: boolean) {
    if (!layer || typeof layer !== 'object' || !('shade' in layer)) return layer;
    const values = layer.shade;
    if (!Array.isArray(values) || values.length !== (intoBoard ? local.length : area))
      throw Error('Unexpected grid answer size');
    for (const value of values) {
      if (value !== null && value !== 0 && value !== 1) throw Error('Invalid shade value');
    }
    if (!intoBoard && provider.some((src, i) => src < 0 && values[i] !== 0 && values[i] !== null))
      throw Error('Shaded excluded cell');
    const shade = intoBoard ? provider.map(i => i < 0 ? 0 : values[i]) : local.map(i => values[i]);
    return { ...layer, shade };
  }

  function state(value: unknown) { return reorder(value, false); }
  function result(value: unknown) {
    if (!value || typeof value !== 'object' || !('facts' in value)) return value;
    return { ...value, facts: reorder(value.facts, true) };
  }
  return { state, result, provider: Object.freeze(provider) };
}
