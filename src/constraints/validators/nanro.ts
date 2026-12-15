import { registerCheckFunction } from './core';
import { checks, components, digits, fail, noShadedSquare, ok } from '../helpers/lattice';
import { partitionRooms } from '../helpers/rooms';

const check = checks(ctx => {
  const parts = partitionRooms(ctx);
  if (!parts) return null;
  const { b, rooms } = parts;
  const values = digits(b, ctx.puzzle.problem);
  const answer = digits(b, ctx.puzzle.answer);
  if (!values || !answer) return null;
  for (const [key, n] of answer) {
    if (values.has(key) && values.get(key) !== n) return null;
    values.set(key, n);
  }
  const occupied = new Set(values.keys());
  for (const mark of Object.values(ctx.puzzle.answer.symbols)) {
    if (mark.symbolType !== 'circle' || mark.pointType && mark.pointType !== 'cell') continue;
    if (!b.cells.has(mark.cellId)) return null;
    occupied.add(mark.cellId);
  }
  const groups = Array.from(rooms.values(), cells => {
    const entries = cells.filter(key => occupied.has(key));
    const distinct = new Set(entries.flatMap(key => values.has(key) ? [values.get(key)!] : []));
    const number = distinct.size === 1 ? distinct.values().next().value : undefined;
    // A circle denotes a number already required in this room. Count cells
    // exactly once even if both a circle and a digit are present.
    const effective = distinct.size ? number : entries.length;
    if (effective !== undefined) for (const id of entries) values.set(id, effective);
    return { cells, distinct, number, count: entries.length };
  });
  return { ...parts, groups, occupied, values };
});
registerCheckFunction('check2x2NumberCell', check(({ b, occupied }) => noShadedSquare(b, occupied)));
registerCheckFunction('checkSideAreaNumber', check(({ b, occupied, values, roomOf }) => {
  for (const key of occupied) for (const other of b.cells.get(key)!.neighbors) {
    if (roomOf.get(key) !== roomOf.get(other) && values.has(key) && values.get(key) === values.get(other)) return fail(key, other);
  }
  return ok;
}));
registerCheckFunction('checkConnectNumber', check(({ b, occupied }) => {
  const groups = components(b, occupied);
  return groups.length > 1 ? fail(...groups[1]) : ok;
}));
for (const name of ['checkNotMultiNum', 'checkNumCountOver', 'checkNumCountLack', 'checkNoEmptyArea']) {
  registerCheckFunction(name, check(({ groups }) => {
    for (const { cells, distinct, number, count } of groups) {
      if (name === 'checkNotMultiNum' && distinct.size > 1) return fail(...cells);
      if (name === 'checkNumCountOver' && number !== undefined && number < count) return fail(...cells);
      if (name === 'checkNumCountLack' && number !== undefined && number > count) return fail(...cells);
      if (name === 'checkNoEmptyArea' && count === 0) return fail(...cells);
    }
    return ok;
  }));
}
