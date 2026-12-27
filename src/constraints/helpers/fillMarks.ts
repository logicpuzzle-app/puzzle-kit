import type { SymbolElement } from '../../types';
import type { FillClue } from '../types';
import { borders, pair, type Lattice } from './lattice';
import { litsReferenceMode, type LitsContext } from './litsBorders';
import { vertexRows } from './vertexRows';
import { countedArrow } from '../schemas/coloring';
import { arrowCounts } from './arrowCounts';


export const validCountDirection = (direction: number | undefined, value: string) =>
  direction === undefined || direction === 0 ? value === '?' : [1, 2, 3, 4].includes(direction);

export const dotSymbol = { circle: 'circle', white: 'circle', gray: 'circle-gray', black: 'circle-filled' } as const;
export const mazeSymbol = {
  start: 'text-clue:S', goal: 'text-clue:G', circle: 'circle', triangle: 'triangle', both: 'text-clue:SG',
} as const;
const mazeMarks: readonly string[] = [mazeSymbol.start, mazeSymbol.goal, mazeSymbol.circle, mazeSymbol.triangle, mazeSymbol.both];
/** S, G, circle and triangle have SDK codes 1–4. Shared S/G is local only. */
export const mazeCode = (symbol: string) => mazeMarks.indexOf(symbol) + 1;
export const guideSymbol = {
  star: 'text-clue:★', question: 'text-clue:?', up: 'text-clue:↑', down: 'text-clue:↓',
  left: 'text-clue:←', right: 'text-clue:→',
} as const;
const guideSteps: readonly string[] = [guideSymbol.question, guideSymbol.up, guideSymbol.down, guideSymbol.left, guideSymbol.right];
export const guideDirection = (symbol: string) => guideSteps.indexOf(symbol);
export type Tone = 'one' | 'black' | 'white' | 'gray';
export type Dot = [number, number, Tone];
export interface ClueDirections {
  star?: string;
  entries: Map<string, [number, number]>;
}

export function dotTone(clue: FillClue, symbol: string): Tone | undefined {
  if (clue === 'contact') return symbol === dotSymbol.circle ? 'one' : undefined;
  if (clue !== 'majority' && clue !== 'roadMajority' && clue !== 'loopMajority') return;
  if (symbol === dotSymbol.white) return 'white';
  if (symbol === dotSymbol.black) return 'black';
  if (symbol === dotSymbol.gray) return 'gray';
}

/** Three separate entity scopes in one external lattice. Each cell center
 * occupies an even/even position. The surrounding frame has no slots. */
export function pointSites(ctx: LitsContext, b: Lattice) {
  const layout = borders(ctx, b, ctx.puzzle.problem);
  if (!layout || b.cells.size !== b.h * b.w) return null;
  const cell = new Map<string, [number,number]>();
  const edge = new Map<string, [number,number]>();
  const vertex = new Map<string, [number,number]>();
  const topology = litsReferenceMode(ctx) === 'topology';
  let nodes;
  try { nodes = vertexRows(ctx.grid, { topology: ctx.topology, useTopology: topology }); }
  catch { return null; }
  for (const [r, row] of b.rows.entries()) {
    for (const [c, id] of row.entries()) {
      cell.set(id, [2*r, 2*c]);
      if (r && c) {
        const v = nodes[r][c];
        if (topology && [id, row[c-1], b.rows[r-1][c], b.rows[r-1][c-1]].some(key =>
          !ctx.topology?.cells.get(key)?.boundaryVertices.includes(v))) return null;
        vertex.set(v, [2*r - 1, 2*c - 1]);
      }
      for (const [dr, dc] of [[0,1],[1,0]]) {
        const neighbor = b.rows[r+dr]?.[c+dc];
        if (neighbor === undefined) continue;
        const side = layout.between.get(pair(id, neighbor));
        if (!side || edge.has(side.id)) return null;
        edge.set(side.id, [2*r + dr, 2*c + dc]);
      }
    }
  }
  return { cell, edge, vertex };
}

function valid(s: Omit<SymbolElement,'id'>) {
  return s.layer === 'problem' && s.rotation === 0 && !s.directions && !s.directionAngles;
}

export function contactValue(clue: FillClue, type: 'cell' | 'edge' | 'vertex', symbol: string) {
  if (clue === 'roadMajority' && type === 'cell') return symbol === mazeSymbol.triangle ? 'triangle' : undefined;
  const tone = dotTone(clue, symbol);
  if (type === 'cell' && tone === 'gray' && clue !== 'loopMajority') return;
  return tone;
}

export function contactPoints(clue: FillClue, ctx: LitsContext, b: Lattice) {
  const sites = pointSites(ctx, b);
  if (!sites) return null;
  const seen = new Set<number>();
  const dots: Dot[] = [];
  const triangles: string[] = [];
  for (const [id, s] of Object.entries(ctx.puzzle.problem.symbols)) {
    if (s.id !== id || !valid(s) || !s.pointType || !Object.hasOwn(sites, s.pointType)) return null;
    const pos = sites[s.pointType].get(s.cellId);
    const tone = contactValue(clue, s.pointType, s.symbolType);
    if (!pos || !tone) return null;
    const [y,x] = pos;
    const n = y * (2*b.w - 1) + x;
    if (seen.has(n)) return null;
    seen.add(n);
    if (tone === 'triangle') triangles.push(s.cellId);
    else dots.push([y,x,tone]);
  }
  return { dots, triangles };
}

export function fillDirections(clue: FillClue, ctx: LitsContext, b: Lattice): ClueDirections | null {
  const { problem } = ctx.puzzle;
  const entries = new Map<string, [number, number]>();
  if (countedArrow(clue)) {
    const arrows = arrowCounts(b, problem);
    if (!arrows || arrows.size !== Object.keys(problem.numbers).length) return null;
    for (const [id, n] of Object.entries(problem.numbers)) {
      const v = arrows.get(n.cellId)?.value;
      if (id !== n.id || n.layer !== 'problem' || n.clueShade !== undefined || v === undefined ||
          !validCountDirection(n.direction, n.value) || (v !== '?' && v > 255)) return null;
      entries.set(n.cellId, [n.direction ?? 0, v === '?' ? -1 : v]);
    }
    return { entries };
  }
  if (clue !== 'guide') return null;
  let star: string | undefined;
  for (const [id, s] of Object.entries(problem.symbols)) {
    if (s.id !== id || !valid(s) || s.pointType !== 'cell' || !b.cells.has(s.cellId)) return null;
    if (s.symbolType === guideSymbol.star) {
      if (star !== undefined) return null;
      star = s.cellId;
    } else {
      const d = guideDirection(s.symbolType);
      if (d < 0 || entries.has(s.cellId)) return null;
      entries.set(s.cellId, [d,-1]);
    }
  }
  return star === undefined ? null : { star, entries };
}
