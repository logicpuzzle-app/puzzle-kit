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
  if (!layout || Object.entries(answer).some(([k, v]) => k !== 'lines' && v && Object.keys(v).length) ||
      Object.entries(answer.lines).some(([id, line]) => id !== line.id)) return null;
  const { hints } = layout;
  const paths = layout.answers(Object.values(answer.lines));
  if (!paths) return null;
  const walls = [...layout.givens, ...paths].flat().map(edge => indices(edge.cells));
  const checks = ctx.schema.validation.flatMap(rule => rule.pzpr?.checklist ?? []).filter(name => supported.has(name));
  return { divisions: {
    checks, borders: walls, unused: indices(hints.unused), labels: pairs(hints.labels),
    arrows: pairs(hints.arrows), compass: pairs(hints.compass), lengths: pairs(hints.lengths),
  } };
})?.checks ?? null;
