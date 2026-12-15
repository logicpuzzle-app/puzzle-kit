import { registerCheckFunction } from './core';
import { blackCells, checks, components, fail, lattice, ok, pair, separateShading } from '../helpers/lattice';
import { arrowCounts } from '../helpers/arrowCounts';
import { cellPaths } from '../helpers/cellPaths';

const check = checks(ctx => {
  const b = lattice(ctx);
  if (!b) return null;
  const arrows = arrowCounts(b, ctx.puzzle.problem);
  const unused = blackCells(b, ctx.puzzle.problem), black = blackCells(b, ctx.puzzle.answer);
  const paths = cellPaths(ctx, b);
  if (!arrows || !unused || !black || !paths) return null;
  for (const id of arrows.keys()) if (unused.has(id)) return null;
  const blocked = new Set([...unused, ...arrows.keys()]);
  return { b, arrows, blocked, black, ...paths };
});

for (const [name, degree] of [['checkLineBranch', 3], ['checkLineCross', 4], ['checkLineDeadend', 1]] as const) {
  registerCheckFunction(name + '_yajilin', check(({ neighbors }) => {
    for (const [id, links] of neighbors) if (links.size === degree) return fail(id);
    return ok;
  }));
}
registerCheckFunction('checkLineOnShadeCell', check(({ blocked, black, neighbors }) => {
  for (const id of blocked) if (black.has(id) || neighbors.get(id)!.size) return fail(id);
  for (const id of black) if (neighbors.get(id)!.size) return fail(id);
  return ok;
}));
registerCheckFunction('checkAdjacentShadeCell_yajilin', check(({ b, black }) => separateShading(b, black)));
registerCheckFunction('checkArrowNumber', check(({ b, arrows, black }) => {
  for (const [id, { ray, value }] of arrows) {
    if (!ray.name || value === '?') continue;
    const { row, col } = b.cells.get(id)!;
    let count = 0;
    for (let r = row + ray.dr, c = col + ray.dc;
      r >= b.top && r < b.top + b.h && c >= b.left && c < b.left + b.w; r += ray.dr, c += ray.dc) {
      const next = b.at(r, c);
      if (next && black.has(next.id)) count++;
    }
    if (count !== value) return fail(id);
  }
  return ok;
}));
registerCheckFunction('checkLineOneLoop_yajilin', check(({ b, neighbors, segments }) => {
  const active = Array.from(neighbors.keys()).filter(id => neighbors.get(id)!.size);
  const loops = components(b, active, (a, c) => segments.has(pair(a, c)));
  return loops.length === 1 ? ok : fail(...active);
}));
registerCheckFunction('checkEmptyCell_yajilin', check(({ blocked, black, neighbors }) => {
  for (const [id, links] of neighbors) if (!blocked.has(id) && !black.has(id) && !links.size) return fail(id);
  return ok;
}));
