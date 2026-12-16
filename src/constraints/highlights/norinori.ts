import { registerHighlightProvider, type HighlightFill } from './core';
import { shadedRooms } from '../helpers/rooms';

registerHighlightProvider('norinori.room-complete', ctx => {
  const state = shadedRooms(ctx);
  const fills: HighlightFill[] = [];
  if (state) for (const cells of state.rooms.values()) {
    if (cells.filter(id => state.black.has(id)).length !== 2) continue;
    for (const cellId of cells) fills.push({ cellId, color: '#60ffa0', opacity: 1, layer: 'under-surfaces' });
  }
  return { fills };
});
