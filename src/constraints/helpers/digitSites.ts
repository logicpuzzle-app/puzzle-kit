export const siteSymbols = {
  stone: 'circle-filled',
  circle: 'circle',
  'no-number': 'square',
  'some-number': 'square-filled',
  unused: 'line-d2',
} as const;

const marks = {
  stones: ['stone'],
  circles: ['circle'],
  squares: ['no-number', 'some-number', 'unused'],
} as const;

export type DigitSites = keyof typeof marks;
export type SiteMark = keyof typeof siteSymbols;

export function siteMark(sites: DigitSites, s: {
  symbolType: string;
  layer: string;
  pointType?: string;
  rotation: number;
  directions?: readonly boolean[];
  directionAngles?: readonly number[];
}) {
  if (s.pointType !== 'cell' || s.rotation !== 0 || s.layer !== 'problem' ||
      s.directions !== undefined || s.directionAngles !== undefined) return;
  return marks[sites].find(key => siteSymbols[key] === s.symbolType);
}

/** Translate a *printed* site into its answer role. The original token
 * stays in the problem, e.g. a white square differs from an excluded cell. */
export function siteRole(sites: DigitSites, mark: SiteMark | null) {
  if (mark === 'no-number' || mark === 'unused') return 'unused';
  if (mark === null) return sites === 'squares' ? null : 'unused';
  return 'question';
}

export function siteClue(sites: DigitSites, value: string | number | null) {
  if (value === null) return siteRole(sites, null);
  if (typeof value === 'number' && sites !== 'stones') return value;
  const key = marks[sites].find(mark => mark === value);
  if (!key) throw Error('Unknown number site');
  return siteRole(sites, key);
}
