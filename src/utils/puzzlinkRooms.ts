import { sampleRoomGraph } from '../rule-kit/rooms.js';

// The two bit streams in a puzz.link sample are already in axis order.
// Only sample slots cross this boundary. The importer resolves board IDs.
export function puzzlinkRooms(height: number, width: number, vertical: boolean[][], horizontal: boolean[][]) {
  if (vertical.length !== height || horizontal.length !== height - 1 ||
    vertical.some(row => row.length !== width - 1) || horizontal.some(row => row.length !== width))
    throw Error('Invalid room dimensions');
  return sampleRoomGraph(height, width, [...vertical.flat(), ...horizontal.flat()].map(Number));
}
