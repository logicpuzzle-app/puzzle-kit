import { registerCheckFunction } from './core';
import { cellLabels, checks, components, fail, lattice, ok, pair } from '../helpers/lattice';
import { cellPaths } from '../helpers/cellPaths';

const check = checks(ctx => {
  const b = lattice(ctx);
  if (!b) return null;
  const labels = cellLabels(b, ctx.puzzle.problem);
  const paths = cellPaths(ctx, b, true);
  if (!labels || !paths || [...labels.values()].some(n => !/^[0-8?○]$/.test(n))) return null;
  return { b, labels, ...paths };
});

registerCheckFunction('checkCrossLine_hashikake', check(({ b, neighbors, labels }) => {
  for (const [key, cells] of neighbors) {
    if (labels.has(key) || !cells.size) continue;
    // Empty cells under a bridge must have the same multiplicity on both sides.
    if (cells.size !== 2) return fail(key);
    const [first, second] = [...cells.keys()].map(id => b.cells.get(id)!);
    if ((first.row !== second.row && first.col !== second.col) || cells.get(first.id) !== cells.get(second.id))
      return fail(key);
  }
  return ok;
}));
registerCheckFunction('checkNumberAndLine_hashikake', check(({ labels, neighbors }) => {
  for (const [id, clue] of labels) {
    const count = [...neighbors.get(id)!.values()].reduce((sum, n) => sum+n, 0);
    if (clue === '?' || (clue === '○' ? count > 0 : count === Number(clue))) continue;
    return fail(id);
  }
  return ok;
}));
registerCheckFunction('checkConnectObject_hashikake', check(({ b, labels, segments, neighbors }) => {
  const active = Array.from(b.cells.keys()).filter(id =>
    neighbors.get(id)!.size > 0 || (labels.has(id) && !['?', '0'].includes(labels.get(id)!)));
  const groups = components(b, active, (a, c) => segments.has(pair(a, c)));
  return groups.length === 1 && labels.size ? ok : fail(...active);
}));
