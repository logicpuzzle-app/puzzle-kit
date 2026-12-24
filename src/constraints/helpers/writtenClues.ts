import { lineAlphabet } from './cellLetters.js';

const common = Object.freeze([6, 8, 10]);

// Signatures of the installed placement readers. Sizes are checked
// against the provider's description before fetching any examples.
export const writtenReadings = {
  'clue-arithmetic': { style: undefined, sizes: Object.freeze([5, 6, 8]), example: '÷3/2', keys: '+−×÷/' },
  'substitute-letters': { style: 'letters', sizes: common, example: 'TA', keys: 'TAPLOGIC' },
  'latin-letters': { style: 'latin', sizes: Object.freeze([4, 6, 8]), example: 'DO·R', keys: lineAlphabet + '·–' },
  'hint-parity': { style: 'oddeven', sizes: Object.freeze([4, 6, 8]), example: '奇偶', keys: '奇偶' },
  'roman-numerals': { style: undefined, sizes: common, example: 'IV', keys: 'IV' },
  'ordered-colors': { style: 'modern', sizes: common, example: '12·23', keys: '·' },
  powers: { style: 'power', sizes: common, example: '2^3', keys: '^' },
} as const;
export type WrittenReading = keyof typeof writtenReadings;
export const isWritten = (operator: unknown): operator is WrittenReading =>
  typeof operator === 'string' && Object.hasOwn(writtenReadings, operator);

const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

// A single run may fill the ring. Multiple runs each need one gap.
function romanRuns(s: string, used = 0, count = 0): boolean {
  if (!s) return count > 0;
  return roman.some((token, index) => {
    const total = used + index + 1;
    return total + (count ? count + 1 : 0) <= 8 && s.startsWith(token) &&
      romanRuns(s.slice(token.length), total, count + 1);
  });
}

function validPower(text: string) {
  if (!/^\d(?:\^\d){1,3}$/.test(text)) return false;
  // Exponents associate from the right. Only zero vs positive matters here.
  let zero = false;
  for (const digit of text.split('^').reverse()) {
    if (digit === '0' && zero) return false;
    zero = digit === '0';
  }
  return true;
}

export function readWritten(raw: string, format: WrittenReading): string | null {
  const text = raw.normalize('NFKC').trim();
  switch (format) {
    case 'clue-arithmetic': {
      const expr = text.replace(/^-/, '−').replace(/^[*xX]/, '×').replace(/^\//, '÷');
      return /^(?:[+×−÷]\d|÷[1-9]\/[1-9])$/.test(expr) ? expr : null;
    }
    case 'substitute-letters':
      return /^[TAPLOGIC]{1,4}$/i.test(text) ? text.toUpperCase() : null;
    case 'latin-letters': {
      if (text === '-' || text === '–') return '–';
      const groups = text.toUpperCase().replace(/[・.]/g, '·').split('·');
      if (groups.some(s => !s || [...s].some(c => !lineAlphabet.includes(c)))) return null;
      // The final group also needs a gap before the first, unless there
      // is only one group. A full ring has no preferred starting point.
      const gaps = groups.length === 1 ? 0 : groups.length;
      return groups.join('').length + gaps <= 8 ? groups.join('·') : null;
    }
    case 'hint-parity':
      return /^[奇偶]{1,4}$/.test(text) ? text : null;
    case 'roman-numerals':
      return /^[iv]{1,6}$/i.test(text) && romanRuns(text.toUpperCase()) ? text.toUpperCase() : null;
    case 'ordered-colors': {
      const pairs = text.replace(/[・.]/g, '·');
      if (pairs === '08' || pairs === '80') return pairs;
      if (!/^[1-7]{2}(?:·[1-7]{2}){0,3}$/.test(pairs)) return null;
      return [...pairs.replaceAll('·', '')].reduce((total, d) => total + Number(d), 0) === 8 ? pairs : null;
    }
    case 'powers':
      return validPower(text) ? text : null;
  }
}
