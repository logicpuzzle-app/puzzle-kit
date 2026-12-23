/** External slots belong to one provider request. The editor stores a cell
 * reference and the order of the clue in the list, never a slot. */
export interface SightClue { cell: number; value: number }

export function readSightClues(input: unknown, area: number): SightClue[] | undefined {
  if (!Array.isArray(input) || input.length > area) return;
  const result: SightClue[] = [];
  const used = new Set<number>();
  for (const item of input) {
    if (!item || typeof item !== 'object' || Array.isArray(item) ||
        Object.keys(item).some(k => k !== 'cell' && k !== 'value')) return;
    const { cell, value } = item;
    if (!Number.isSafeInteger(cell) || cell < 0 || cell >= area || used.has(cell) ||
        !Number.isSafeInteger(value) || value < 1 || value > area) return;
    used.add(cell);
    result.push({ cell, value });
  }
  return result;
}
