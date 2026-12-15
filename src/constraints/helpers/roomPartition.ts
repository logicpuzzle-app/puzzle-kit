import type { GridConfig, PuzzleState } from '../../types';
import { roomSource } from '../inputProfile';
import { partitionRooms } from './rooms';

export const needsRoomMap = (selection: Parameters<typeof roomSource>[0]) => roomSource(selection) === 'grid';

/** Format adapters consume the same partition as native checks, but on a
 * Grid projection. No labels or coordinates are carried across requests. */
export function gridRooms(grid: GridConfig, puzzle: PuzzleState) {
  const result = partitionRooms({ puzzle, grid, topology: null, referenceMode: 'grid' });
  if (!result) return null;
  return { board: result.b, borders: result.borders, roomMap: Object.fromEntries(result.roomOf) };
}
