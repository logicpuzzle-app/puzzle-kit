import type { PuzzleElements } from '../../types';
import { jointMark } from '../../utils/vertexClueSymbols.js';
import { PairSet } from '../../utils/endpointPairs.js';
import { markedSegment, vertexTargets } from './markedVertices';
import { litsReferenceMode, type LitsContext } from './litsBorders';

function only(layer: PuzzleElements, field: 'symbols' | 'lines') {
  return Object.entries(layer).every(([key, values]) => key === field || !values || !Object.keys(values).length);
}

export function jointLayout(ctx: LitsContext) {
  const { grid, puzzle, topology } = ctx;
  if (!only(puzzle.problem, 'symbols')) return null;
  const board = { grid, puzzle, topology, useTopology: litsReferenceMode(ctx) === 'topology' };
  const layout = vertexTargets(board, 'kouchoku');
  if (!layout) return null;
  const { marked, points } = layout;
  const slots = new Map<string, number>();
  for (const [id, { row, col }] of points) slots.set(id, row * (grid.cols + 1) + col);
  const marks = Array<number>(slots.size).fill(-1);
  for (const s of Object.values(puzzle.problem.symbols)) {
    const slot = slots.get(s.cellId), joint = jointMark(s.symbolType);
    if (slot === undefined || !joint || marks[slot] !== -1) return null;
    marks[slot] = joint.index;
  }
  return { marks, marked, slots };
}

export function jointAnswer(ctx: LitsContext) {
  const { answer } = ctx.puzzle;
  const layout = jointLayout(ctx);
  if (!layout || !only(answer, 'lines')) return null;
  const selected = new PairSet();
  const segments: [number, number][] = [];
  for (const [id, stroke] of Object.entries(answer.lines)) {
    const ends = markedSegment(stroke, layout.marked);
    if (id !== stroke.id || !ends || selected.has(ends)) return null;
    selected.add(ends);
    const a = layout.slots.get(ends[0]), b = layout.slots.get(ends[1]);
    if (a === undefined || b === undefined) return null;
    segments.push([a, b]);
  }
  return { marks: layout.marks, segments };
}
