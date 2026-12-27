import { expect, it } from 'vitest';
import { puzzlinkRooms } from '../utils/puzzlinkRooms';

it('reads unequal bit streams in puzz.link order and numbers rooms by their first sample cell', () => {
  const { rooms, labels } = puzzlinkRooms(2, 3, [[true, false], [false, true]], [[true, true, false]]);
  expect(rooms).toEqual([[0], [1, 2, 5], [3, 4]]);
  expect(labels).toEqual([0, 1, 1, 2, 2, 1]);
  expect(puzzlinkRooms(1, 1, [[]], []).rooms).toEqual([[0]]);
  expect(() => puzzlinkRooms(2, 2, [[false], [false]], [[false]])).toThrow();
});
