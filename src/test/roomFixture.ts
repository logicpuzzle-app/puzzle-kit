import { expect } from 'vitest';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { runDataDrivenValidation } from '../constraints/validators';
import { createRuleSession } from '../rule-kit/session';
import { solverBoard } from '../rule-kit/solverBoard';
import { solverKitUrl } from '../solver/sdkInput';
import { createEmptyElements } from '../store/slices/elements/state';
import type { GridTopology } from '../utils/topology/types';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';

export const open = (pid: string, example = false) => createRuleSession(constraintCatalog.getSchema(pid)!, example);
export const url = (session: ReturnType<typeof open>) => {
  const input = solverBoard(session.store.getState());
  return solverKitUrl(session.schema.pid, input.grid, input.problem);
};
export const board = (pid: string) => {
  const session = open(pid);
  const { store, schema } = session;
  expect(store.getState().importPuzzle(JSON.stringify(fixture))).toBe(true);
  store.setState({ currentSchemaId: schema.pid, puzzle: { problem: createEmptyElements(), answer: createEmptyElements() } });
  const s = store.getState();
  s.setActiveLayer('problem');
  s.historyManager.clear();
  const check = (puzzle = store.getState().puzzle) => runDataDrivenValidation(puzzle, s.grid, schema, {}, s.topology, 'topology');
  return { s, store, check, session };
};
export function rotateFixture(source: GridTopology) {
  const topology = structuredClone(source);
  // Rotate the fixture through 180 degrees, preserving incidence. The
  // first logical cell shares its exact ID with a vertex and a frame edge.
  for (const cell of topology.cells.values()) {
    const [r, c] = cell.index!;
    cell.row = 1 - r!;
    cell.col = 1 - c!;
    cell.index = [cell.row, cell.col];
    cell.center = { x: 168 - cell.center.x, y: 168 - cell.center.y };
  }
  for (const vertex of topology.vertices.values()) {
    const [r, c] = vertex.index!;
    vertex.row = 2 - r!;
    vertex.col = 2 - c!;
    vertex.index = [vertex.row, vertex.col];
    vertex.position = { x: 168 - vertex.position.x, y: 168 - vertex.position.y };
  }
  for (const edge of topology.edges.values()) {
    edge.midpoint = { x: 168 - edge.midpoint.x, y: 168 - edge.midpoint.y };
  }
  return topology;
}
