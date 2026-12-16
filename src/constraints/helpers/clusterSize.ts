/** Range accepted by the installed rule editor for a positive group quota. */
export function validClusterSize(size: unknown): size is number {
  return typeof size === 'number' && Number.isInteger(size) && size >= 1 && size <= 144;
}
