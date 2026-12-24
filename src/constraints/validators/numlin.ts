import { registerCheckFunction } from './core';
import { cellLabels, checks, components, fail, lattice, ok, pair } from '../helpers/lattice';
import { cellPaths } from '../helpers/cellPaths';

const check = checks(ctx => {
  const b = lattice(ctx);
  if (!b) return null;
  const labels = cellLabels(b, ctx.puzzle.problem);
  const paths = cellPaths(ctx, b);
  if (!labels || !paths || [...labels.values()].some(n => !/^(?:[1-9]\d*|\?)$/.test(n))) return null;
  const active = [...b.cells.keys()].filter(id => paths.neighbors.get(id)!.size);
  const groups = components(b, active, (a, c) => paths.segments.has(pair(a, c)));
  return { ...paths, labels, groups: groups.map(cells => ({ cells, ends: cells.filter(id => labels.has(id)) })) };
});
registerCheckFunction('checkLineExist_numlin', check(({ segments }) => segments.size ? ok : fail()));
registerCheckFunction('checkLineBranch_numlin', check(({ neighbors }) => {
  for (const [id, links] of neighbors) if (links.size === 3) return fail(id);
  return ok;
}));
registerCheckFunction('checkLineCross_numlin', check(({ neighbors }) => {
  for (const [id, links] of neighbors) if (links.size > 3) return fail(id);
  return ok;
}));
registerCheckFunction('checkTripleObject', check(({ groups }) => {
  for (const { ends } of groups) if (ends.length > 2) return fail(...ends);
  return ok;
}));
registerCheckFunction('checkLinkSameNumber', check(({ groups, labels }) => {
  for (const { ends } of groups) if (ends.length === 2 && labels.get(ends[0]) !== labels.get(ends[1])) return fail(...ends);
  return ok;
}));
registerCheckFunction('checkLineOverLetter', check(({ neighbors, labels }) => {
  for (const id of labels.keys()) if (neighbors.get(id)!.size > 1) return fail(id);
  return ok;
}));
registerCheckFunction('checkDeadendConnectLine', check(({ neighbors, labels }) => {
  for (const [id, links] of neighbors) if (links.size === 1 && !labels.has(id)) return fail(id);
  return ok;
}));
registerCheckFunction('checkDisconnectLine', check(({ groups }) => {
  for (const { ends, cells } of groups) if (ends.length < 2) return fail(...cells);
  return ok;
}));
registerCheckFunction('checkNoLineObject', check(({ neighbors, labels }) => {
  for (const id of labels.keys()) if (!neighbors.get(id)!.size) return fail(id);
  return ok;
}));
