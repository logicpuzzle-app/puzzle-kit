import type { LineElement, SymbolElement } from '../../types';
import type { CellLineInfo, Direction } from '../validators/core';
import type { LitsContext } from './litsBorders';
import type { RectangularCell } from './rectangularBoard';
import { cellPaths } from './cellPaths';
import { blackCells, borders, cellLabels, lattice, type Lattice } from './lattice';

export function lineInfo(b: Lattice, cell: RectangularCell | undefined, links?: Iterable<string>): CellLineInfo {
  const directions = new Set<Direction>();
  if (cell && links) for (const key of links) {
    const next = b.cells.get(key)!;
    if (next.row !== cell.row) directions.add(next.row < cell.row ? 'up' : 'down');
    if (next.col !== cell.col) directions.add(next.col < cell.col ? 'left' : 'right');
  }
  const count = directions.size;
  const isStraight = count === 2 && (directions.has('left') && directions.has('right')
    || directions.has('up') && directions.has('down'));
  return { count, directions, isStraight, isCurve: count === 2 && !isStraight };
}

export function cellSymbols(b: Lattice, symbols: Record<string, SymbolElement>) {
  const map = new Map<string, SymbolElement>();
  for (const symbol of Object.values(symbols)) {
    if (symbol.pointType && symbol.pointType !== 'cell' || b.excluded.has(symbol.cellId)) continue;
    if (!b.cells.has(symbol.cellId) || map.has(symbol.cellId)) return null;
    map.set(symbol.cellId, symbol);
  }
  return map;
}

/** Public check helpers use playable row/column coordinates. Resolve them only
 * when requested, so checks for other board shapes do not require a lattice. */
export function validationQueries(ctx: LitsContext) {
  let board: Lattice | null | undefined;
  let unresolved = false;
  function read<T>(load: (b: Lattice) => T | null) {
    let data: T | null | undefined;
    return () => {
      if (board === undefined) board = lattice(ctx);
      if (data === undefined) data = board && load(board);
      if (!data) unresolved = true;
      return data;
    };
  }
  const labels = read(b => cellLabels(b, ctx.puzzle.problem));
  const symbols = read(b => cellSymbols(b, ctx.puzzle.problem.symbols));
  const shades = read(b => blackCells(b, ctx.puzzle.answer));
  const paths = read(b => cellPaths(ctx, b, true));
  const lines = read(b => {
    const geometry = borders(ctx, b, ctx.puzzle.problem);
    if (!geometry) return null;
    const map = new Map<string, LineElement>();
    const vertices = new Set(Array.from(geometry.edges.values()).flatMap(edge => [edge.from, edge.to]));
    for (const [key, line] of Object.entries(ctx.puzzle.answer.lines)) {
      if (line.isFree || line.lineTarget === 'cell' || line.lineTarget === 'wall') continue;
      if (line.lineTarget !== 'edge' && (line.fromType !== 'vertex' || line.toType !== 'vertex')) continue;
      if (line.fromType && line.fromType !== 'vertex' || line.toType && line.toType !== 'vertex') return null;
      if (line.edgeId !== undefined && !geometry.edges.has(line.edgeId)) return null;
      if (line.from !== undefined || line.to !== undefined || line.edgeId === undefined) {
        if (line.from === undefined || line.to === undefined || !vertices.has(line.from) || !vertices.has(line.to)) return null;
        if (line.edgeId !== undefined) {
          const edge = geometry.edges.get(line.edgeId)!;
          if (!(edge.from === line.from && edge.to === line.to || edge.from === line.to && edge.to === line.from)) return null;
        }
      }
      map.set(key, line);
    }
    return map;
  });
  const cellAt = (r: number, c: number) => {
    if (board === undefined) board = lattice(ctx);
    if (!board) unresolved = true;
    return board?.cell(r, c);
  };
  const methods = {
    getCellLines(r: number, c: number): CellLineInfo {
      const cell = cellAt(r, c);
      if (!board) return { count: 0, directions: new Set(), isStraight: false, isCurve: false };
      return lineInfo(board, cell, cell && paths()?.neighbors.get(cell.id)?.keys());
    },
    getEdgeLines: () => lines() ?? new Map<string, LineElement>(),
    getSymbol(r: number, c: number) {
      const cell = cellAt(r, c);
      return cell ? symbols()?.get(cell.id) ?? null : null;
    },
    getNumber(r: number, c: number) {
      const cell = cellAt(r, c);
      return cell ? labels()?.get(cell.id) ?? null : null;
    },
    getNumberByCellId: (key: string) => labels()?.get(key) ?? null,
    isCellShaded(r: number, c: number) {
      const cell = cellAt(r, c);
      return cell ? shades()?.has(cell.id) ?? false : false;
    },
  };
  return {
    methods,
    unresolved: () => unresolved,
    beginCheck: () => { unresolved = false; },
  };
}
