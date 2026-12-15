import { registerCheckFunction } from './core';
import { checks, digits, fail, lattice, ok } from '../helpers/lattice';

const check = checks(ctx => {
  const b = lattice(ctx);
  if (!b) return null;
  const clues = digits(b, ctx.puzzle.problem), answers = digits(b, ctx.puzzle.answer);
  if (!clues || !answers) return null;
  for (const [id, value] of clues) if (answers.has(id) && answers.get(id) !== value) return null;
  const values = new Map([...answers, ...clues]);
  const counts = new Map<string, number>();
  for (const group of [...b.rows, ...b.columns]) {
    const freq = new Map<number, number>();
    for (const id of group) {
      const n = values.get(id);
      if (n !== undefined) freq.set(n, (freq.get(n) ?? 0) + 1);
    }
    for (const id of group) {
      const n = values.get(id);
      if (n !== undefined) counts.set(id, (counts.get(id) ?? -1) + freq.get(n)!);
    }
  }
  return { b, values, counts };
});

registerCheckFunction('checkRowsColsTooManyNumber', check(({ values, counts }) => {
  for (const [id, value] of values) if (counts.get(id)! > value) return fail(id);
  return ok;
}));
registerCheckFunction('checkRowsColsNotEnoughNumber', check(({ values, counts }) => {
  for (const [id, value] of values) if (counts.get(id)! < value) return fail(id);
  return ok;
}));
registerCheckFunction('checkNoNumCell', check(({ b, values }) => {
  for (const id of b.cells.keys()) if (!values.has(id)) return fail(id);
  return ok;
}));
