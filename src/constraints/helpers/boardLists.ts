/** An ordered list is one board clue. Duplicate entries can represent
 * distinct pieces, so neither the editor nor the wire format deduplicates. */
export const boardLists = {
  dominoes: {
    sizes: Object.freeze([4, 5]),
    initial: ['1–2'],
    input: 'ruleDb.dominoList', summary: 'ruleDb.dominoLabel',
    error: 'ruleDb.dominoFormat', hint: 'ruleDb.dominoHint',
    parse: (s: string) => s.replace(/\s*[-−－–ー]\s*/gu, '–'),
    accepts: (s: string) => /^[1-3]–[1-3]$/u.test(s),
  },
} as const;

export type BoardList = keyof typeof boardLists;

export function validList(key: BoardList, entries: unknown, area: number): entries is string[] {
  if (!Array.isArray(entries) || !entries.length || entries.length > area) return false;
  for (const entry of entries) {
    if (typeof entry !== 'string' || !boardLists[key].accepts(entry)) return false;
  }
  return true;
}

export function readListInput(key: BoardList, text: string, area: number) {
  const spec = boardLists[key];
  const entries = text.normalize('NFKC').split(/[,、\n]/u).map(s => spec.parse(s.trim()));
  return validList(key, entries, area) ? entries : undefined;
}
