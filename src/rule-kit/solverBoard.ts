import { gridRooms, needsRoomMap } from '../constraints/helpers/roomPartition';
import { vertexTargets, type BoardGeometry } from '../constraints/helpers/markedVertices';
import { hexRoomTargets } from '../constraints/helpers/hexRoomBorders';
import { lattice } from '../constraints/helpers/lattice';
import { workerBoard } from '../solver/workerBoard';
import { createEmptyElements } from '../store/slices/elements/state';
import type { ProgramSource } from './branchExamples';

type Board = Parameters<typeof workerBoard>[0] & { workspaceHexRooms?: true; workspaceGeometry?: BoardGeometry };

/** Augment a request-scoped worker projection with the edited room labels. */
export function solverBoard(source: Board, program?: ProgramSource) {
  if (program && !!source.workspaceHexRooms !== ('constraints' in program && !!program.board?.hexRooms))
    throw Error('Incompatible room workspace');
  const plan = program && 'constraints' in program ? program.board : undefined;
  const kind = plan?.joinMarks ? 'marked-pairs' : plan?.answer === 'tiles' ? plan.tile : undefined;
  if (source.workspaceGeometry && program && source.workspaceGeometry !== kind)
    throw Error('Incompatible geometry workspace');
  const geometry = kind ?? source.workspaceGeometry;
  if (geometry && (source.currentSchemaId !== null || !vertexTargets(source, geometry)))
    throw Error('Invalid vertex input');
  if (source.workspaceHexRooms) {
    // A hexagonal divider is a new, explicitly typed cell pair. Reject
    // incomplete endpoints before the legacy line reader can infer kinds.
    const board = lattice({ ...source, referenceMode: source.useTopology ? 'topology' : 'grid' });
    if (source.currentSchemaId !== null || !hexRoomTargets(board, source.puzzle.problem.lines))
      throw Error('Unresolved hexagonal room border');
  }
  const view = workerBoard(source);
  if (!needsRoomMap(source.currentSchemaId)) return view;
  const rooms = gridRooms(view.grid, { problem: view.problem, answer: createEmptyElements() });
  if (!rooms) throw Error('Unresolved room boundary');
  return { ...view, problem: { ...view.problem, roomMap: rooms.roomMap } };
}
