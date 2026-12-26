import { registerHighlightProvider } from './core';
import { cellReport } from '../validators/projection';
import { roomShading } from '../validators/shading';

registerHighlightProvider('norinori.room-complete', ctx => {
  const result = cellReport(ctx, roomShading);
  return { fills: (result?.highlights ?? []).map(cellId =>
    ({ cellId, color: '#60ffa0', opacity: 1, layer: 'under-surfaces' as const })) };
});
