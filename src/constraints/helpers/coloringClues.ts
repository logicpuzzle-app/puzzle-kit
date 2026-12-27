import { shipPart } from './fleet';
import { shapeBank, type Piece } from './shapeBank';
import { growthClues, type Growth } from './growth';
import { contactPoints, fillDirections, mazeCode, type Dot, type ClueDirections } from './fillMarks';
import { circleClue } from '../../utils/circleClues';
import { readVertexSymbol } from '../../utils/vertexClueSymbols';
import { alphabet } from './cellLetters';
import { contactClue, countedArrow, fillOutside, fillQuota, hasFillRooms, numberFill, symbolFill, type Coloring } from '../schemas/coloring';
import { cellLabels, type Lattice } from './lattice';
import { litsReferenceMode, type LitsContext } from './litsBorders';
import { vertexRows } from './vertexRows';
import { readCount, validParameters } from './boardCounts';
import { streamTokens } from './outsideSymbol';
import { outsideClues } from './runClues';

type Profile = Pick<Coloring, 'clue' | 'min' | 'max'>;

export interface FillBoundary {
  quota?: number;
  totals?: (number | null)[];
  runs?: (number[] | null)[];
}

function perimeter(profile: Profile, ctx: LitsContext, { h, w }: Lattice): FillBoundary | null {
  const { problem } = ctx.puzzle;
  if (fillQuota(profile.clue)) {
    const parameters = problem.ruleParameters;
    if (!validParameters('clusterSize', parameters, h * w)) return null;
    const quota = readCount('clusterSize', parameters?.clusterSize, h * w);
    const max = profile.clue === 'stars' ? Math.min(w, h) : w * h;
    if (!quota || quota > max || (profile.clue === 'stars' && h !== w)) return null;
    return { quota };
  }
  const kind = fillOutside(profile.clue);
  if (!kind) return {};
  const outside = outsideClues(problem, kind, h, w);
  if (!outside) return null;
  const totals: FillBoundary['totals'] = [];
  const runs: FillBoundary['runs'] = [];
  for (const [first, last, count] of [[outside.row, outside.sides.right, h], [outside.column, outside.sides.bottom, w]] as const) {
    for (let i = 0; i < count; i++) {
      const a = first.get(i), b = last.get(i);
      if (a && b && a[0] !== b[0]) return null;
      const values = a ?? b;
      if (kind === 'stream-runs') {
        runs.push(values ? streamTokens(String(values[0])) : null);
        continue;
      }
      if (values?.some(n => typeof n !== 'number')) return null;
      if (kind === 'outside-runs') runs.push(values?.map(Number) ?? null);
      else totals.push(values ? Number(values[0]) : null);
    }
  }
  return kind === 'outside-runs' || kind === 'stream-runs' ? { runs } : { totals };
}

interface ColoringHints {
  labels: Map<string, number>;
  printedBlack: Set<string>;
  vertices?: (number | null)[];
  boundary: FillBoundary;
  dots?: Dot[];
  directions?: ClueDirections;
  growth?: Growth;
  pieces?: Piece[];
}

/** Lossless input shared by the checking and SDK boundaries. A vertex
 * slot is never interpreted as a cell, even if their keys are equal. */
export function coloringClues(profile: Profile, ctx: LitsContext, b: Lattice): ColoringHints | null {
  const { problem } = ctx.puzzle;
  const { clue, min, max } = profile;
  const fields = new Set<string>();
  if (clue === 'vertex' || contactClue(clue) || clue === 'guide' || symbolFill(clue)) fields.add('symbols');
  if (clue === 'growth') {
    const growth = growthClues(ctx,b);
    return growth && { growth, labels: new Map([...growth.blocked, ...growth.given].map(id => [id, growth.blocked.has(id) ? 1 : 2])),
      printedBlack: growth.given, boundary: {} };
  }
  if (numberFill(clue)) fields.add('numbers');
  if (clue === 'park' || clue === 'fleet' || fillQuota(clue)) fields.add('ruleParameters');
  if (fillOutside(clue)) {
    fields.add('rowClues');
    fields.add('colClues');
  }
  if (hasFillRooms(clue)) {
    for (const field of ['roomMap', 'lines', 'walls', 'edges']) fields.add(field);
  }
  if (Object.entries(problem).some(([key, value]) => !fields.has(key) && value && Object.keys(value).length)) return null;
  const labels = new Map<string, number>();
  const printedBlack = new Set<string>();
  const boundary = perimeter(profile, ctx, b);
  if (!boundary) return null;
  if (contactClue(clue)) {
    const marks = contactPoints(clue, ctx, b);
    if (!marks) return null;
    for (const id of marks.triangles) labels.set(id, 3);
    return { labels, printedBlack, boundary, dots: marks.dots };
  }
  if (countedArrow(clue) || clue === 'guide') {
    const directions = fillDirections(clue, ctx, b);
    return directions && { labels, printedBlack, boundary, directions };
  }
  if (clue === 'vertex') {
    let rows: string[][];
    try {
      rows = vertexRows(ctx.grid, { topology: ctx.topology, useTopology: litsReferenceMode(ctx) === 'topology' });
    } catch {
      return null;
    }
    const keys = rows.flat();
    const index = new Map(keys.map((id, slot) => [id, slot]));
    const vertices = Array<number | null>(keys.length).fill(null);
    for (const [id, symbol] of Object.entries(problem.symbols)) {
      const slot = index.get(symbol.cellId);
      const value = readVertexSymbol(symbol.symbolType);
      if (symbol.pointType !== 'vertex' || symbol.id !== id || symbol.layer !== 'problem' ||
        slot === undefined || vertices[slot] !== null || typeof value !== 'number') return null;
      vertices[slot] = value;
    }
    return { vertices, labels, printedBlack, boundary };
  }
  if (symbolFill(clue)) {
    for (const [id, symbol] of Object.entries(problem.symbols)) {
      const { cellId, symbolType } = symbol;
      if (symbol.id !== id || symbol.layer !== 'problem' || (symbol.pointType ?? 'cell') !== 'cell' ||
        !b.cells.has(cellId) || labels.has(cellId)) return null;
      if (clue === 'maze') {
        const code = mazeCode(symbolType);
        if (!code || symbol.pointType !== 'cell' || symbol.rotation !== 0 ||
            symbol.directions || symbol.directionAngles) return null;
        labels.set(cellId, code);
        continue;
      }
      if ((clue === 'park' || clue === 'fleet') && (symbol.pointType !== 'cell' || symbol.rotation !== 0 || symbol.directions || symbol.directionAngles)) return null;
      if (clue === 'fleet') {
        const part = shipPart(symbolType);
        if (!part) return null;
        labels.set(cellId,part.code);
        if (part.code !== 0) printedBlack.add(cellId);
        continue;
      }
      if (clue === 'camps' ? symbolType !== 'treePine' : !circleClue(symbolType)) return null;
      const black = circleClue(symbolType) === 'black';
      labels.set(cellId, Number(black));
      if (clue === 'snake' || black) printedBlack.add(cellId);
    }
  } else {
    const values = cellLabels(b, problem);
    if (!values || values.size !== Object.keys(problem.numbers).length) return null;
    for (const [id, n] of Object.entries(problem.numbers)) {
      if (n.id !== id || n.direction || n.angle || n.layer !== 'problem' || n.position !== 'center') return null;
      if (clue === 'pillars' && (n.sightOrder !== undefined || n.candidates ||
          n.angle !== undefined || n.direction !== undefined && n.direction !== 0)) return null;
      if (clue === 'dual') {
        if (n.clueShade === 'black') printedBlack.add(n.cellId);
        else if (n.clueShade !== 'white') return null;
      } else if (n.clueShade !== undefined) return null;
    }
    for (const [id, text] of values) {
      if (clue === 'letters') {
        const letter = alphabet.indexOf(text);
        if (text.length !== 1 || letter < 0) return null;
        labels.set(id, letter + 1);
      } else if (text === '?') labels.set(id, -1);
      else {
        const n = Number(text);
        if (!Number.isSafeInteger(n) || n < min || n > (max ?? b.cells.size) || String(n) !== text) return null;
        labels.set(id, n);
      }
    }
  }
  if (clue === 'park' || clue === 'fleet') {
    const pieces = shapeBank(problem.ruleParameters);
    return pieces && { labels, printedBlack, boundary, pieces };
  }
  return { labels, printedBlack, vertices: undefined, boundary };
}
