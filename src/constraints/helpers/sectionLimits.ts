/** Each cell belongs to two straight sections. A loose wall still ends a
 * section even if the two cells can reach each other by a different route. */
export function sectionLimits<T>(rows: readonly (readonly T[])[], blocked: (a: T, b: T) => boolean) {
  if (!rows.length || !rows[0].length || rows.some(row => row.length !== rows[0].length))
    throw Error('Invalid section grid');
  const limits = new Map<T, number>();
  const columns = rows[0].map((_, c) => rows.map(row => row[c]));
  for (const line of [...rows, ...columns]) {
    let start = 0;
    for (let end = 1; end <= line.length; end++) {
      if (end < line.length && !blocked(line[end - 1], line[end])) continue;
      const length = end - start;
      for (let i = start; i < end; i++) {
        const cell = line[i];
        limits.set(cell, Math.min(limits.get(cell) ?? length, length));
      }
      start = end;
    }
  }
  return limits;
}
