import { components, fail, ok } from '../helpers/lattice';
import { roomCheck } from '../helpers/rooms';
import { registerCheckFunction } from './core';

for (const name of ['checkOverShadeCell', 'checkSingleShadeCell']) {
  registerCheckFunction(name, roomCheck(({ b, black }) => {
    const bad = components(b, black).find(group => name === 'checkOverShadeCell' ? group.length > 2 : group.length < 2);
    return bad ? fail(...bad) : ok;
  }));
}
for (const [name, invalid] of [
  ['checkOverShadeCellInArea', (n: number) => n > 2],
  ['checkSingleShadeCellInArea', (n: number) => n === 1],
  ['checkNoShadeCellInArea', (n: number) => n === 0],
] as const) {
  registerCheckFunction(name, roomCheck(({ rooms, black }) => {
    for (const cells of rooms.values()) {
      const shaded = cells.filter(id => black.has(id));
      if (invalid(shaded.length)) return fail(...(shaded.length ? shaded : cells));
    }
    return ok;
  }));
}
