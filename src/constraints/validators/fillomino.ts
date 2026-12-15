import { registerCheckFunction } from './core';
import { blackCells, borders, cellLabels, checks, components, digits, fail, lattice, ok, pair } from '../helpers/lattice';

const check = checks(ctx => {
  const b = lattice(ctx);
  if (!b) return null;
  const unused = blackCells(b, ctx.puzzle.problem);
  const clues = cellLabels(b, ctx.puzzle.problem);
  const answers = digits(b, ctx.puzzle.answer);
  const problem = borders(ctx, b, ctx.puzzle.problem);
  const answer = borders(ctx, b, ctx.puzzle.answer);
  if (!clues || !answers || !unused || !problem || !answer) return null;
  const values = new Map(answers);
  for (const [key, label] of clues) {
    if (unused.has(key)) return null;
    if (label === '?') continue;
    if (!/^[1-9]\d*$/.test(label) || (values.has(key) && values.get(key) !== Number(label))) return null;
    values.set(key, Number(label));
  }
  for (const id of unused) if (answers.has(id)) return null;
  const active = [...b.cells.keys()].filter(id => !unused.has(id));
  const walls = new Set([...problem.blocked, ...answer.blocked]);
  // A fully numbered solution defines implicit borders. Partial labels may be
  // used with a complete partition without requiring both kinds of answer.
  const numeric = active.every(key => values.has(key));
  const rooms = components(b, active, (u, v) => !walls.has(pair(u, v)) && (!numeric || values.get(u) === values.get(v)));
  const owner = new Map<string, string[]>();
  const exempt = new Set<string[]>();
  for (const room of rooms) {
    for (const id of room) owner.set(id, room);
    if (room.some(id => clues.get(id) === '?') && room.every(id => !clues.has(id) || clues.get(id) === '?')) exempt.add(room);
  }
  return { rooms, values, walls, owner, exempt, b, active, numeric, drawn: !!answer.blocked.size };
});
registerCheckFunction('checkRegionSize', check(({ rooms, values }) => {
  for (const room of rooms) for (const id of room) {
    if (values.has(id) && values.get(id) !== room.length) return fail(...room);
  }
  return ok;
}));
registerCheckFunction('checkAdjacentSameNumber', check(({ b, walls, owner, exempt, active }) => {
  for (const id of active) for (const next of b.cells.get(id)!.neighbors) {
    const a = owner.get(id)!, c = owner.get(next);
    if (!c) continue;
    if (a === c ? walls.has(pair(id, next)) : a.length === c.length && !exempt.has(a) && !exempt.has(c)) return fail(id, next);
  }
  return ok;
}));
registerCheckFunction('checkEmptyCell_fillomino', check(({ active, numeric, drawn, values }) =>
  active.length && (numeric || drawn) ? ok : fail(...active.filter(id => !values.has(id)))));
