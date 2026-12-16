import { registerCheckFunction } from './core';
import { borders, cellLabels, checks, components, fail, lattice, ok, pair } from '../helpers/lattice';

const check = checks(ctx => {
  const b = lattice(ctx);
  if (!b) return null;
  const lines = borders(ctx, b, ctx.puzzle.answer);
  const labels = cellLabels(b, ctx.puzzle.problem);
  if (!lines || !labels) return null;
  const rooms = components(b, b.cells.keys(), (a, c) => !lines.blocked.has(pair(a, c)));
  return { b, rooms, lines, labels };
});

registerCheckFunction('checkRoomOneNumber', check(({ rooms, labels }) => {
  for (const room of rooms) {
    const count = room.filter(id => labels.has(id)).length;
    if (count !== 1) return { ...fail(...room), tag: count ? '0' : '1' };
  }
  return ok;
}));
registerCheckFunction('checkRoomRect', check(({ b, rooms }) => {
  for (const room of rooms) {
    const cells = room.map(id => b.cells.get(id)!);
    const rows = cells.map(c => c.row), cols = cells.map(c => c.col);
    if ((Math.max(...rows) - Math.min(...rows) + 1) * (Math.max(...cols) - Math.min(...cols) + 1) !== room.length)
      return fail(...room);
  }
  return ok;
}));
registerCheckFunction('checkRoomSize', check(({ rooms, labels }) => {
  for (const room of rooms) for (const id of room) {
    const clue = labels.get(id);
    if (clue !== undefined && clue !== '?' && clue !== '○' && clue !== String(room.length)) return fail(...room);
  }
  return ok;
}));
registerCheckFunction('checkDividedRoom', check(({ rooms, lines }) => {
  // Partial internal borders cannot be treated as a solved rectangle.
  const owner = new Map<string, string[]>();
  for (const room of rooms) for (const id of room) owner.set(id, room);
  for (const key of lines.blocked) {
    const [a, b] = lines.between.get(key)!.cells;
    if (owner.get(a) === owner.get(b)) return fail(a, b);
  }
  return ok;
}));
