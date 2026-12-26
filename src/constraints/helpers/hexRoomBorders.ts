import type { LineElement } from '../../types/index.js';
import { hexagons, faceTargets } from './faceMesh.js';
import type { Lattice } from './lattice.js';

export function hexRoomEdges(h: number, w: number) {
  return hexagons('hex-rooms', h, w).edges;
}

type Divider = Omit<LineElement, 'id'>;

function divider(from: string, to: string): Divider {
  return { from, to, fromType: 'cell', toType: 'cell', lineTarget: 'cell', layer: 'problem',
    style: 'solid', thickness: 'normal', color: '#000000' };
}

function sameSide(side: { from: string; to: string }, line: Divider) {
  return (side.from === line.from && side.to === line.to) || (side.from === line.to && side.to === line.from);
}

export function hexRoomSide<T extends { from: string; to: string }>(sides: readonly T[], line: Divider) {
  if (line.layer !== 'problem' || line.lineTarget !== 'cell' || line.isFree || line.directed ||
      line.edgeId !== undefined || line.boundaryClue !== undefined || line.fromType !== 'cell' || line.toType !== 'cell' ||
      line.style !== 'solid' || line.thickness !== 'normal' || line.color !== '#000000') return;
  return sides.find(side => sameSide(side, line));
}

/** These borders separate a pair of hexagons, even on a diagonal of the
 * backing grid. There is no corresponding square-grid edge. Only store
 * the two current cell references and the line annotation's own ID. */
export function hexRoomTargets(board: Lattice | null, lines: Record<string, LineElement>) {
  const faces = faceTargets('hex-rooms', board);
  if (!board || !faces) return;
  const sides = hexRoomEdges(board.h, board.w).map(side => {
    const from = faces[side.first].cellId, to = faces[side.second].cellId;
    return { ...side, from, to, placement: divider(from, to), lineId: undefined as string | undefined };
  });
  for (const [id, line] of Object.entries(lines)) {
    const target = hexRoomSide(sides, line);
    if (id !== line.id || !target || target.lineId !== undefined) return;
    target.lineId = id;
  }
  return sides;
}
