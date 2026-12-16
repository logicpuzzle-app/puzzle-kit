import { components, fail, ok } from '../helpers/lattice';
import { roomClueCheck } from '../helpers/rooms';
import { registerCheckFunction } from './core';

for (const name of ['checkAttainedSize', 'checkUnshadedSize']) {
  registerCheckFunction(name, roomClueCheck(({ b, black, rooms, clues }) => {
    for (const [room, { cell, value }] of clues) {
      const white = rooms.get(room)!.filter(id => !black.has(id));
      const groups = components(b, white);
      if (name === 'checkAttainedSize') {
        if (value > 0 && !groups.some(group => group.length >= value)) return fail(cell);
      } else {
        const over = groups.find(group => group.length > value);
        if (over) return fail(...over);
      }
    }
    return ok;
  }));
}
