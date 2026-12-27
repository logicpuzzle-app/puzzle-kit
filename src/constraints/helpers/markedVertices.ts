import type { LineElement, SymbolElement } from '../../types';
import type { PuzzleStore } from '../../store/slices/types';
import { resolveBoardPoint } from '../../utils/lineReferences';
import { vertexRows } from './vertexRows';
import type { TileKind } from './answerTiles';
import { angleMarks, jointMark, readVertexSymbol } from '../../utils/vertexClueSymbols.js';
import { pair } from '../../utils/endpointPairs.js';

export function angleSymbol(symbolType: string) {
  const mark = readVertexSymbol(symbolType);
  return angleMarks.find(value => value === mark);
}

export type BoardGeometry = TileKind | 'marked-pairs' | 'kouchoku';
export const joinsVertices = (kind?: BoardGeometry) => kind === 'marked-pairs' || kind === 'kouchoku';
type Board = Pick<PuzzleStore, 'grid' | 'topology' | 'useTopology' | 'puzzle'>;

export function vertexMark(kind: BoardGeometry, mark: Omit<SymbolElement, 'id'>) {
  if (mark.layer !== 'problem' || mark.pointType !== 'vertex' || mark.rotation !== 0 ||
      mark.directions !== undefined || mark.directionAngles !== undefined) return false;
  if (kind === 'kouchoku') return !!jointMark(mark.symbolType);
  return kind === 'diagonal' ? typeof readVertexSymbol(mark.symbolType) === 'number'
    : kind === 'marked-pairs' && angleSymbol(mark.symbolType) !== undefined;
}

/** Consult the board again for hit testing, editing and validation. A retained
 * vertex outside the playable rectangle cannot become a new endpoint. */
export function vertexTargets(board: Board, kind: BoardGeometry) {
  try {
    const points = new Map<string, { row: number; col: number }>();
    vertexRows(board.grid, board).forEach((row, r) => row.forEach((id, c) => points.set(id, { row: r, col: c })));
    const marked = new Set<string>();
    for (const [key, entry] of Object.entries(board.puzzle.problem.symbols)) {
      if (key !== entry.id || !vertexMark(kind, entry) || !points.has(entry.cellId) || marked.has(entry.cellId) ||
          !resolveBoardPoint(entry.cellId, 'vertex', board)) return;
      marked.add(entry.cellId);
    }
    return { points, marked };
  } catch {
    return;
  }
}

export function markedSegment(line: Omit<LineElement, 'id'>, marked: ReadonlySet<string>) {
  const { from, to } = line;
  if (line.layer !== 'answer' || line.fromType !== 'vertex' || line.toType !== 'vertex' ||
      line.lineTarget !== 'edge' || line.edgeId !== undefined || line.style !== 'solid' ||
      line.isFree || line.directed !== undefined || line.boundaryClue !== undefined ||
      line.fromX !== undefined || line.fromY !== undefined || line.toX !== undefined || line.toY !== undefined ||
      line.strokeId !== undefined || line.arrowDirection !== undefined ||
      from === undefined || to === undefined || from === to || !marked.has(from) || !marked.has(to)) return;
  return pair(from, to);
}
