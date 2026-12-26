import { isBlackSurface } from '../helpers/lattice';
import { divisionLayout } from '../helpers/divisionLayout';
import { divisionProfile } from '../inputProfile';
import { divisionChecks } from '../schemas/divisions';
import type { Checklist } from './core';
import { cellReport } from './projection';

const supported = new Set(divisionChecks);

export const divisions: Checklist = ctx => cellReport(ctx, ({ b, indices, pairs }) => {
  const kind = divisionProfile(ctx.schema);
  const { answer } = ctx.puzzle;
  const layout = kind && divisionLayout(ctx, kind, b);
  if (!layout || Object.entries(answer).some(([k, v]) => k !== 'lines' && !(kind === 'domino' && k === 'surfaces') && v && Object.keys(v).length) ||
      Object.entries(answer.lines).some(([id, line]) => id !== line.id)) return null;
  const { hints } = layout;
  const black = new Set<string>();
  if (kind === 'domino') for (const [id, s] of Object.entries(answer.surfaces)) {
    if (s.id !== id || s.layer !== 'answer' || !b.cells.has(s.cellId) || black.has(s.cellId) ||
        typeof s.color !== 'string' || s.displayMode !== undefined && s.displayMode !== 'fill' || !isBlackSurface(s)) return null;
    black.add(s.cellId);
  }
  const paths = layout.answers(Object.values(answer.lines));
  if (!paths) return null;
  const walls = [...layout.givens, ...paths].flat().map(edge => indices(edge.cells));
  const checks = ctx.schema.validation.flatMap(rule => rule.pzpr?.checklist ?? []).filter(name => supported.has(name));
  return { divisions: {
    ...(kind === 'chocolate' && { gray: indices(hints.gray) }),
    ...(kind === 'cities' && { provinceBorders: layout.givens.flat().map(edge => indices(edge.cells)) }),
    ...(kind === 'domino' && { shaded: indices(black) }),
    checks, borders: walls, unused: indices(hints.unused), labels: pairs(hints.labels),
    arrows: pairs(hints.arrows), compass: pairs(hints.compass), lengths: pairs(hints.lengths),
  } };
})?.checks ?? null;
