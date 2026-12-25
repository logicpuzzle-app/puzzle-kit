import type { GridConfig, PuzzleElements } from '../types';
import type { PuzzleStore } from '../store/slices/types';
import type { LitsBorders } from '../constraints/helpers/litsBorders';
import { emptyBoundaryRuns, readBoundaryRun } from '../constraints/helpers/boundaryRuns';
import { vertexRows } from './vertexClues';
import { orderedAdjacencies } from './rooms';
import { sharedEdge } from './lineSlots';

/** Index only the interior of the current board. Resolve every reference
 * through incidence, including when Grid and Topology use different keys. */
export function boundarySlots(grid: GridConfig, cells: string[][], borders: LitsBorders,
    session?: Pick<PuzzleStore, 'useTopology' | 'topology'>) {
  const edge = orderedAdjacencies(cells).map(pair => sharedEdge(borders, pair).id);
  const vertex = vertexRows(grid, session).slice(1, -1).flatMap(row => row.slice(1, -1));
  const expected = emptyBoundaryRuns(grid.rows, grid.cols);
  for (const point of ['edge', 'vertex'] as const) {
    const keys = point === 'edge' ? edge : vertex;
    if (keys.length !== expected[point].length || new Set(keys).size !== keys.length)
      throw Error('Incomplete or ambiguous boundary geometry');
  }
  return { edge, vertex };
}

export function projectBoundaryRuns(grid: GridConfig, problem: PuzzleElements, cells: string[][], borders: LitsBorders) {
  const keys = boundarySlots(grid, cells, borders);
  const index = {
    edge: new Map(keys.edge.map((key, slot) => [key, slot])),
    vertex: new Map(keys.vertex.map((key, slot) => [key, slot])),
  };
  const result = emptyBoundaryRuns(grid.rows, grid.cols);
  for (const symbol of Object.values(problem.symbols)) {
    const point = symbol.pointType;
    const label = readBoundaryRun(symbol.symbolType);
    if (symbol.layer !== 'problem' || (point !== 'edge' && point !== 'vertex') || label === undefined)
      throw Error('Invalid boundary symbol');
    const slot = index[point].get(symbol.cellId);
    if (slot === undefined || result[point][slot] !== null) throw Error('Unresolved or duplicate boundary symbol');
    result[point][slot] = label;
  }
  return result;
}
