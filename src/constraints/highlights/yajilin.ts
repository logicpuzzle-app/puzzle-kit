import { registerHighlightProvider } from './core';
import { cellReport } from '../validators/projection';
import { arrowGuide } from '../validators/lines';

registerHighlightProvider('yajilin.clue-satisfied', ctx => {
  const result = cellReport(ctx, arrowGuide);
  return { textStyles: (result?.highlights ?? []).map(cellId =>
    ({ cellId, target: 'directional' as const, color: '#8c8c8c' })) };
});
