import { fail, ok } from '../helpers/lattice';
import { roomCheck } from '../helpers/rooms';
import { registerCheckFunction } from './core';

for (const name of ['checkRoomSymm', 'checkFractal']) {
  registerCheckFunction(name, roomCheck(({ b, rooms, roomOf, black }) => {
    for (const [room, ids] of rooms) {
      const cells = ids.map(id => b.cells.get(id)!);
      const rows = cells.map(c => c.row), cols = cells.map(c => c.col);
      const rowSum = Math.min(...rows) + Math.max(...rows);
      const colSum = Math.min(...cols) + Math.max(...cols);
      for (const cell of cells) {
        const other = b.at(rowSum - cell.row, colSum - cell.col);
        if (!other || roomOf.get(other.id) !== room) return fail(...ids);
        if (name === 'checkFractal' && black.has(other.id) !== black.has(cell.id)) return fail(...ids);
      }
    }
    return ok;
  }));
}
