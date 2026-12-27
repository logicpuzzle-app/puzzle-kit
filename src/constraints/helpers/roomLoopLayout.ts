import { divisionDomain, unusedSquare } from './divisionClues';
import { tileValue } from './answerTiles';
import { circleClue } from '../../utils/circleClues';
import type { PuzzleElements } from '../../types';
import { hasRoomCount } from '../schemas/roomLoops';
import type { RoomLoopClue } from '../types';
import { isBlackSurface, type Lattice } from './lattice';
import { litsReferenceMode, type LitsContext } from './litsBorders';
import { inDomain } from './numberSpec';
import { partitionRooms } from './rooms';

export function onlyLoopFields(layer: PuzzleElements, keys: string[]) {
  return Object.entries(layer).every(([key, v]) => keys.includes(key) || !v || !Object.keys(v).length);
}

/** Keep the drawn sides, including cuts that do not split a room. An
 * imported map can supply additional, implicit dividers. */
export function loopWalls(ctx: LitsContext) {
  const { problem } = ctx.puzzle;
  for (const [id, l] of Object.entries(problem.lines)) {
    if (id !== l.id || l.layer !== 'problem' || l.isFree || l.directed || l.boundaryClue ||
        l.lineTarget !== 'wall' && l.lineTarget !== 'edge') return null;
  }
  const layout = partitionRooms({ ...ctx, referenceMode: litsReferenceMode(ctx) });
  if (!layout) return null;
  const { borders, roomOf } = layout;
  const walls = borders.resolveLines(Object.values(problem.lines));
  if (!walls || walls.some(path => !path.length)) return null;
  const fixed = new Set<string>();
  for (const path of walls) for (const edge of path) {
    if (edge.cells.length !== 2 || fixed.has(edge.id)) return null;
    fixed.add(edge.id);
  }
  const sides: string[][] = [];
  for (const { id, cells } of borders.between.values()) {
    const [a, c] = cells;
    if (!roomOf.has(a) || !roomOf.has(c)) return null;
    if (fixed.has(id) || roomOf.get(a) !== roomOf.get(c)) sides.push(cells);
  }
  return { sides, roomOf };
}

export function roomLoopLayout(ctx: LitsContext, clue: RoomLoopClue, b: Lattice) {
  const { problem } = ctx.puzzle;
  if (b.cells.size !== b.h * b.w || !onlyLoopFields(problem, ['lines', 'roomMap', 'numbers', 'symbols', 'surfaces'])) return null;
  const walls = loopWalls(ctx);
  if (!walls) return null;
  const { sides, roomOf } = walls;
  const unused = new Set<string>();
  const lengths = new Map<string, number[]>();
  const labels = new Map<string, number>();
  const rooms = new Set<number>();
  const domain = { min: 0, max: b.cells.size, marks: ['?'] };
  for (const [id, n] of Object.entries(problem.numbers)) {
    const owner = roomOf.get(n.cellId);
    if (owner === undefined || n.id !== id ||
        n.layer !== 'problem' || !b.cells.has(n.cellId) || n.position !== 'center' ||
        n.direction !== undefined || n.angle !== undefined || n.clueShade !== undefined ||
        n.sightOrder !== undefined || n.candidates) return null;
    if (clue === 'rail') {
      if (lengths.has(n.cellId) || unused.has(n.cellId)) return null;
      if (n.value === unusedSquare) unused.add(n.cellId);
      else {
        if (!inDomain(divisionDomain('lengths'), n.value)) return null;
        lengths.set(n.cellId, [...n.value].map(v => v === '?' ? -1 : Number(v)));
      }
      continue;
    }
    if (!hasRoomCount(clue) || rooms.has(owner) || !inDomain(domain, n.value)) return null;
    rooms.add(owner);
    // A printed zero is unrestricted only in Country Road.
    labels.set(n.cellId, n.value === '?' || clue === 'pass' && n.value === '0' ? -1 : Number(n.value));
  }
  for (const [id, s] of Object.entries(problem.symbols)) {
    if (id !== s.id || s.layer !== 'problem' || s.pointType !== 'cell' ||
        !b.cells.has(s.cellId) || labels.has(s.cellId)) return null;
    if (clue === 'diagonal') {
      const value = tileValue('diagonal', s);
      if (value === undefined) return null;
      labels.set(s.cellId,value);
      continue;
    }
    const tone = circleClue(s.symbolType);
    if (clue !== 'symbols' || !tone) return null;
    labels.set(s.cellId, tone === 'white' ? 1 : 2);
  }
  for (const [id, s] of Object.entries(problem.surfaces)) {
    if (clue !== 'unused' || id !== s.id || s.layer !== 'problem' || !isBlackSurface(s) ||
        !b.cells.has(s.cellId) || unused.has(s.cellId)) return null;
    unused.add(s.cellId);
  }
  return { labels, lengths, unused, sides, roomOf };
}

export function loopAnswer(answer: PuzzleElements, shaded: boolean, b: Lattice, edgeNotes = false) {
  // Edge notes are validated against the actual traced segments.
  if (!onlyLoopFields(answer, edgeNotes ? ['lines', 'surfaces', 'symbols'] : ['lines', 'surfaces'])) return null;
  for (const [id, l] of Object.entries(answer.lines)) {
    if (l.id !== id || l.layer !== 'answer' || l.isFree || l.directed || l.boundaryClue ||
        l.lineTarget !== 'cell' || l.style !== 'solid') return null;
  }
  const occupied = new Set<string>();
  const black = new Set<string>();
  for (const [id, s] of Object.entries(answer.surfaces)) {
    if (!shaded || id !== s.id || s.layer !== 'answer' || !b.cells.has(s.cellId) ||
        occupied.has(s.cellId) || !isBlackSurface(s) && s.displayMode !== 'dot') return null;
    occupied.add(s.cellId);
    if (isBlackSurface(s)) black.add(s.cellId);
  }
  return black;
}
