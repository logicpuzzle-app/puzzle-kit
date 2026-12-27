import type { NumberSpec } from '../constraints/helpers/numberSpec.js';

interface DigitFormat {
  digits: NumberSpec;
  numeric?: NumberSpec;
}

/** These describe printed hints and answer domains. The installed
 * program alone implements the constraints on the numbers. */
export function digitFormat(style: string, tools: string[]): DigitFormat | undefined {
  const positive: NumberSpec = { min: 1, marks: [] };
  const fixed = (limit: NumberSpec['limit']) => {
    const digits = { ...positive, limit };
    return { digits, numeric: digits };
  };
  switch (style) {
    case 'roomDigits': return fixed('activeRoomSize');
    case 'districtRanks': return fixed('districtRank');
    case 'sectionDigits': return fixed('sectionLength');
    case 'sequence': return fixed('activeCells');
    case 'stoneSequence': return { digits: { ...positive, limit: 'activeCells', sites: 'stones' } };
    case 'circleDigits': return { digits: { ...positive, max: 999, sites: 'circles' },
      numeric: { ...positive, max: 999, clueFrame: 'circle' } };
    case 'pairedDigits': return { digits: { ...positive, limit: 'pathDistance', sites: 'squares', blank: 0 },
      numeric: { ...positive, limit: 'pathDistance' } };
    case 'boundedDigits': return { digits: { ...positive, max: 999 }, numeric: { ...positive, max: 999 } };
    case 'heights': return fixed('longSide');
    case 'sandwich': return { digits: { ...positive, limit: 'halfSide' } };
    case 'neighbourDigits':
    case 'viewDigits': {
      const digits: NumberSpec = style === 'viewDigits'
        ? { min: 0, limit: 'visibleCells', marks: [], blank: 23 }
        : { ...positive, max: 4, blank: 0 };
      return { digits, numeric: { ...digits, marks: ['?'], sharedClue: 'question' } };
    }
    case 'onePerRoom': {
      const digits: NumberSpec = { ...positive, limit: 'roomSize', blank: 0,
        ...(tools.includes('cross') && { blockedBy: 'cross' }) };
      return { digits, numeric: tools.includes('gray') ? { ...digits, overlay: 'gray' } : digits };
    }
    case 'markedRoom':
      return { digits: { ...positive, limit: 'distance', blank: 0 },
        numeric: { ...positive, limit: 'distance', clueFrame: 'corner', sharedClue: 'room' } };
    case 'roomProduct':
      return { digits: { ...positive, limit: 'longSide' },
        numeric: { ...positive, max: 999999, clueFrame: 'corner', sharedClue: 'product' } };
    case 'sumCells': {
      const optional = tools.includes('question');
      return { digits: { ...positive, blockedBy: 'wall', max: optional ? 3 : 9, ...(optional && { blank: 0 }) },
        numeric: { min: 0, max: optional ? 12 : tools.includes('edge-rope') ? 36 : 44,
          marks: optional ? ['?'] : [], clueFrame: 'black' } };
    }
  }
}

export function roomHint(spec: NumberSpec | undefined) {
  const hint = spec?.sharedClue;
  return hint === 'room' || hint === 'product' ? hint : undefined;
}

export function roomDigit(spec: NumberSpec | undefined, value: unknown) {
  const prefix = roomHint(spec);
  if (prefix && typeof value === 'string' && value.startsWith(prefix + ':')) return value.slice(prefix.length + 1);
}

/** Keep the wire token in the puzzle. Only a fixed number or excluded
 * cell occupies an answer slot. A question requires an entry there. */
export function answerSite(spec: NumberSpec | undefined, clue: string | number | null) {
  if (clue === 'wall' || clue === 'cross' || (clue === 'question' && spec?.clueFrame === 'black')) return 'unused';
  if (typeof clue !== 'string') return clue;
  if (roomDigit(spec, clue) !== undefined) return null;
  if (spec?.overlay === 'gray') {
    if (clue === 'gray') return null;
    if (clue.startsWith('gray:')) return Number(clue.slice('gray:'.length));
  }
  return clue;
}

// View reserves 23 for an empty site, including on boards where 23
// itself is a legal count. Only this format shifts larger wire values.
export function encodeDigit(n: number, spec?: NumberSpec) {
  return spec?.blank === 23 && n >= 23 ? n + 1 : n;
}

export function decodeDigit(n: number, spec?: NumberSpec) {
  return spec?.blank === 23 && n > 23 ? n - 1 : n;
}
