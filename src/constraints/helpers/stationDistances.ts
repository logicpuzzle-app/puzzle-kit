// City names are unknowns, not positions. A station has no city attached to
// it until the solver finds one assignment that fits every distance.
export const stationToken = 'station';
const separator = ' – ';

function cities(line: string) {
  const [from, to, ...extra] = line.split(separator);
  if (!from || !to || extra.length || from === to) return;
  for (const name of [from, to])
    if (name !== name.trim() || /[,、，=＝\p{Cc}\p{Zl}\p{Zp}]/u.test(name)) return;
  return [from, to];
}

export function parseDistance(text: string) {
  const parts = text.split(/[=＝]/u);
  if (parts.length !== 2) return text;
  const pair = parts[0].trim();
  // Preserve hyphens inside a name such as "Saint-Malo".
  const ends = pair.includes('–') ? pair.split('–') : /\s[-−－]\s/u.test(pair)
    ? pair.split(/\s[-−－]\s/u) : pair.split(/[-−－]/u);
  if (ends.length !== 2) return text;
  // NFKC also converts superscripts and circled numbers into valid distances.
  const distance = parts[1].trim();
  if (!/^[0-9０-９]+$/u.test(distance)) return text;
  return ends.map(name => name.trim()).join(separator) + ' = ' + distance.normalize('NFKC');
}

export function isDistance(text: string, area: number) {
  const [pair, n, ...extra] = text.split(' = ');
  return !extra.length && !!cities(pair) && /^[1-9][0-9]*$/u.test(n) && Number(n) <= area;
}

// An unordered pair occurs at most once. Incomplete distance tables are
// legal, including an empty table for a problem with stations only.
export function distanceCityCount(entries: readonly string[]) {
  const names = new Set<string>();
  const seen = new Set<string>();
  for (const line of entries) {
    const endpoints = cities(line.split(' = ')[0]);
    if (!endpoints) return;
    const key = JSON.stringify(endpoints.sort());
    if (seen.has(key)) return;
    seen.add(key);
    for (const name of endpoints) names.add(name);
  }
  return names.size;
}

export function enoughStations(entries: readonly string[], count: number) {
  const names = distanceCityCount(entries);
  return names !== undefined && count >= 2 && names <= count;
}
