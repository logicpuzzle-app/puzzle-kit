import { registerHighlightProvider } from './core';
import { illumination } from '../helpers/illumination';

registerHighlightProvider('akari.light-beams', ctx => {
  const state = illumination(ctx);
  return { fills: Array.from(state?.lit ?? [], cellId =>
    ({ cellId, color: '#ffe08a', opacity: 0.45, layer: 'under-lines' as const })) };
});
