import { registerHighlightProvider } from './core';
import { cellReport } from '../validators/projection';
import { litsShading } from '../validators/shading';

registerHighlightProvider('lits.tetromino-region', ctx => {
  const result = cellReport(ctx, litsShading);
  return { fills: (result?.highlights ?? []).map(cellId =>
    ({ cellId, color: '#60ffa0', opacity: 1, layer: 'under-surfaces' as const })) };
});
