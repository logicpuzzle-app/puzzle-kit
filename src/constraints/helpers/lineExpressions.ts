import { ringBounds } from './boardBounds.js';

// Each candidate is a multiset of at least two nonempty runs. Enumerate in
// nondecreasing order so the last run is the largest for − and ÷. A gap
// costs one cell and unused space can be filled with white cells.
const minimumLength = new Map<string, number>();
let computed = 0;

function ratio(a: number, b: number) {
  let x = a, y = b;
  while (y) [x, y] = [y, x % y];
  return x === b ? String(a / x) : (a / x) + '/' + (b / x);
}

function prepare(length: number) {
  if (!Number.isSafeInteger(length) || length < 3 || length > ringBounds.maxSide) return false;
  if (length <= computed) return true;
  function keep(expr: string, size: number) {
    if ((minimumLength.get(expr) ?? Infinity) > size) minimumLength.set(expr, size);
  }
  function visit(start: number, used: number, sum: number, product: number) {
    for (let n = start; n <= length - used; n++) {
      const size = used + n;
      if (sum && size > computed) {
        keep('+' + (sum + n), size);
        keep('−' + (n < sum ? '(' + (n - sum) + ')' : n - sum), size);
        keep('×' + (product * n), size);
        keep('÷' + ratio(n, product), size);
      }
      if (size + 1 + n <= length) visit(n, size + 1, sum + n, product * n);
    }
  }
  visit(1, 0, 0, 1);
  computed = length;
  return true;
}

// Long lines can have thousands of results. Use typed input instead.
export const maxSuggestedLength = 14;

export function lineExpressions(length: number) {
  if (length > maxSuggestedLength || !prepare(length)) return [];
  return [...minimumLength].filter(([, size]) => size <= length).map(([expr]) => expr).sort();
}

export function readExpression(raw: string, length: number): string | null {
  if (raw.length > 48 || !prepare(length)) return null;
  let text = raw.normalize('NFKC').trim().replace(/^-/, '−').replace(/^[xX*]/, '×').replace(/^\//, '÷')
    .replace(/^−(?:−|-)(\d+)$/, '−(-$1)').replace('(−', '(-');
  // Accept an exact decimal or fraction in the editor. Canonical snapshots
  // still carry the reduced form and the original arithmetic sign.
  const fraction = /^÷(\d+)([.,/])(\d+)$/.exec(text);
  if (fraction) {
    const [, whole, separator, part] = fraction;
    const over = separator === '/';
    const a = Number(over ? whole : whole + part);
    const b = over ? Number(part) : 10 ** part.length;
    if (![a, b].every(n => Number.isSafeInteger(n) && n > 0)) return null;
    text = '÷' + ratio(a, b);
  }
  return (minimumLength.get(text) ?? Infinity) <= length ? text : null;
}
