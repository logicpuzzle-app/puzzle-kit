import { registerCheckFunction } from './core';
import { fail, isBlackSurface, lattice, ok, unavailable } from '../helpers/lattice';
import { cellPaths } from '../helpers/cellPaths';

registerCheckFunction('checkNoLine', ctx => {
  const b = lattice(ctx);
  const paths = b && cellPaths(ctx, b);
  if (!b || !paths) return unavailable;
  const skipped = new Set<string>();
  for (const surface of Object.values(ctx.puzzle.problem.surfaces)) {
    if (b.excluded.has(surface.cellId) || (surface.displayMode !== 'dot' && !isBlackSurface(surface))) continue;
    if (!b.cells.has(surface.cellId)) return unavailable;
    skipped.add(surface.cellId);
  }
  for (const [id, links] of paths.neighbors) {
    if (skipped.has(id) === Boolean(links.size)) return fail(id);
  }
  return ok;
});
