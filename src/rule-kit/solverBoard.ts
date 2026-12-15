import { gridRooms, needsRoomMap } from '../constraints/helpers/roomPartition';
import { workerBoard } from '../solver/workerBoard';
import { createEmptyElements } from '../store/slices/elements/state';

/** Augment a request-scoped worker projection with the edited room labels. */
export function solverBoard(source: Parameters<typeof workerBoard>[0]) {
  const view = workerBoard(source);
  if (!needsRoomMap(source.currentSchemaId)) return view;
  const rooms = gridRooms(view.grid, { problem: view.problem, answer: createEmptyElements() });
  if (!rooms) throw Error('Unresolved room boundary');
  return { ...view, problem: { ...view.problem, roomMap: rooms.roomMap } };
}
