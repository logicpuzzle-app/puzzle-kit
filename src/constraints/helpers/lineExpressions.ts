import { algorithm } from '../../algorithms/runtime.js';
import { ringBounds } from './boardBounds.js';

// Cache only the board-independent vocabulary of arithmetic hints. Every
// value is the shortest line on which the corresponding hint is possible.
let minimumLength = new Map<string, number>();
let computed = 0;
function prepare(length: number) {
  if (!Number.isSafeInteger(length) || length < 3 || length > ringBounds.maxSide) return false;
  if (length <= computed) return true;
  const table = algorithm<[string, number][]>({ expressions: length });
  if (!table) return false;
  minimumLength = new Map(table);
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
    const reduced = algorithm<string>({ ratio: [a, b] });
    if (!reduced) return null;
    text = '÷' + reduced;
  }
  return (minimumLength.get(text) ?? Infinity) <= length ? text : null;
}
