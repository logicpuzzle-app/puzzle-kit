import { registerCheckFunction } from './core';
import { checks, components, fail, lattice, ok, pair } from '../helpers/lattice';
import { cellPaths } from '../helpers/cellPaths';
import { cellSymbols, lineInfo } from '../helpers/validationQueries';

// Shared degree and connectivity conditions for paths on cell centers.
const check = checks(ctx => {
  const b = lattice(ctx);
  const paths = b && cellPaths(ctx, b);
  if (!b || !paths) return null;
  const info = new Map(Array.from(b.cells, ([id, cell]) =>
    [id, lineInfo(b, cell, paths.neighbors.get(id)!.keys())]));
  return { b, ...paths, info, symbols: ctx.puzzle.problem.symbols };
});

registerCheckFunction('checkLineExist', check(({ segments }) => segments.size ? ok : fail()));
for (const [name, invalid] of [
  ['checkLineBranch', (degree: number) => degree > 2],
  ['checkLineCross', (degree: number) => degree === 4],
  ['checkLineDeadend', (degree: number) => degree === 1],
] as const) {
  registerCheckFunction(name, check(({ neighbors }) => {
    for (const [id, links] of neighbors) if (invalid(links.size)) return fail(id);
    return ok;
  }));
}
registerCheckFunction('checkLineOneLoop', check(({ b, segments, neighbors }) => {
  const active = Array.from(neighbors.keys()).filter(id => neighbors.get(id)!.size);
  const groups = components(b, active, (a, c) => segments.has(pair(a, c)));
  return groups.length <= 1 ? ok : fail(...groups[1]);
}));

const white = new Set(['circle', 'circle-empty', 'circle-unshade']);
const black = new Set(['circle-filled', 'circle-shade']);
for (const name of ['checkWhitePearlStraight', 'checkBlackPearlTurn', 'checkBlackPearlExtend',
  'checkWhitePearlTurnNeighbor', 'checkNoLinePearl']) {
  registerCheckFunction(name, check(({ b, info, neighbors, symbols }) => {
    const pearls = cellSymbols(b, symbols);
    if (!pearls) return { ok: false, unavailable: true };
    for (const [id, pearl] of pearls) {
      const light = white.has(pearl.symbolType);
      if (!light && !black.has(pearl.symbolType)) continue;
      const here = info.get(id)!;
      if (name === 'checkNoLinePearl' && !here.count) return fail(id);
      if (here.count !== 2) continue;
      if (light && name === 'checkWhitePearlStraight' && !here.isStraight) return fail(id);
      if (!light && name === 'checkBlackPearlTurn' && !here.isCurve) return fail(id);
      const next = Array.from(neighbors.get(id)!.keys(), key => info.get(key)!);
      if (light && name === 'checkWhitePearlTurnNeighbor' && next.every(p => p.isStraight)) return fail(id);
      if (!light && name === 'checkBlackPearlExtend' && next.some(p => p.isCurve)) return fail(id);
    }
    return ok;
  }));
}
