import { registerCheckFunction } from './core';
import { checks, fail, ok } from '../helpers/lattice';
import { illumination } from '../helpers/illumination';

const check = checks(illumination);
registerCheckFunction('checkLightConflict', check(({ conflict }) => conflict ? fail(...conflict) : ok));
registerCheckFunction('checkUnlit', check(({ b, lit, walls }) => {
  for (const id of b.cells.keys()) if (!walls.has(id) && !lit.has(id)) return fail(id);
  return ok;
}));
registerCheckFunction('checkWallNumberNe', check(({ b, lamps, labels }) => {
  for (const [id, value] of labels) {
    if (value !== '?' && b.cells.get(id)!.neighbors.filter(key => lamps.has(key)).length !== Number(value)) return fail(id);
  }
  return ok;
}));
