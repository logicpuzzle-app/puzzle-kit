import { slalomCourse } from '../helpers/slalom';
import { curveClues } from '../helpers/curves';
import { balloonClues } from '../helpers/balloonClues';
import { pencilClues } from '../helpers/pencilClues';
import { borders } from '../helpers/lattice';
import { buildingClues, golfClues } from '../helpers/routeClues';
import { castleClues, pipeClues } from '../helpers/wallPipes';
import { boxClues, directedClues } from '../helpers/directedClues';
import { circleClues, type CirclePath } from '../helpers/circlePaths';
import type { LitsContext } from '../helpers/litsBorders';
import { loopWalls, onlyLoopFields } from '../helpers/roomLoopLayout';
import { slots } from '../../algorithms/slots.js';
import { arrowCounts } from '../helpers/arrowCounts';
import { cellPaths } from '../helpers/cellPaths';
import { blackCells, cellLabels, isBlackSurface, plainCellNumbers } from '../helpers/lattice';
import { slitherlinkBoard } from '../helpers/slitherlinkBoard';
import { cellSymbols } from '../helpers/validationQueries';
import type { Checklist } from './core';
import { cellReport, checklist, numbers, report, type View } from './projection';

export function segments({ b, ctx, index }: View, double = false, edgeNotes = false) {
  const paths = cellPaths(ctx, b, double);
  if (!paths) return null;
  if (edgeNotes) {
    const seen = new Set<string>();
    for (const [id, mark] of Object.entries(ctx.puzzle.answer.symbols)) {
      const edge = paths.edges.edges.get(mark.cellId);
      if (mark.id !== id || mark.layer !== 'answer' || mark.pointType !== 'edge' ||
          mark.symbolType !== 'cross' || mark.rotation !== 0 || edge?.cells.length !== 2 ||
          seen.has(edge.id) || paths.neighbors.get(edge.cells[0])?.has(edge.cells[1])) return null;
      seen.add(edge.id);
    }
  }
  return Array.from(b.cells.keys(), id =>
    Array.from(paths.neighbors.get(id)!, ([next, weight]) => [index(next), weight]));
}

export const mashu = checklist(view => {
  const paths = segments(view);
  if (!paths) return null;
  const symbols = cellSymbols(view.b, view.ctx.puzzle.problem.symbols);
  const pearls = symbols && view.pairs(symbols).flatMap(([i, s]) => {
    if (['circle', 'circle-empty', 'circle-unshade'].includes(s.symbolType)) return [[i, 1]];
    if (['circle-filled', 'circle-shade'].includes(s.symbolType)) return [[i, 2]];
    return [];
  });
  return { mashu: { paths, pearls } };
});

export const hashikake = checklist(view => {
  const labels = numbers(cellLabels(view.b, view.ctx.puzzle.problem), /^[0-8?○]$/);
  const paths = segments(view, true);
  return labels && paths && { hashikake: { labels: view.pairs(labels), paths } };
});

export const numlin = checklist(view => {
  const labels = numbers(cellLabels(view.b, view.ctx.puzzle.problem), /^(?:[1-9]\d*|\?)$/);
  const paths = segments(view);
  return labels && paths && { numlin: { labels: view.pairs(labels), paths } };
});

export const simpleloop = checklist(view => {
  const paths = segments(view);
  const skipped = new Set<string>();
  for (const s of Object.values(view.ctx.puzzle.problem.surfaces)) {
    if (view.b.excluded.has(s.cellId) || (s.displayMode !== 'dot' && !isBlackSurface(s))) continue;
    skipped.add(s.cellId);
  }
  return paths && { simpleloop: { paths, skipped: view.indices(skipped) } };
});

function rayData({ b, ctx, index, indices }: View) {
  const black = blackCells(b, ctx.puzzle.answer);
  const arrows = arrowCounts(b, ctx.puzzle.problem);
  return black && arrows && {
    black: indices(black),
    arrows: Array.from(arrows, ([id, { value, ray }]) => [index(id), value === '?' ? -1 : value, ray.dr, ray.dc]),
  };
}

export function arrowGuide(view: View) {
  const arrows = rayData(view);
  return arrows && { arrows };
}

export const yajilin = checklist(view => {
  const rays = rayData(view);
  const unused = blackCells(view.b, view.ctx.puzzle.problem);
  const paths = segments(view);
  return rays && unused && paths && { yajilin: { ...rays, paths, unused: view.indices(unused) } };
});

function circlePaths(pid: CirclePath): Checklist {
  return checklist(view => {
    const { problem, answer } = view.ctx.puzzle;
    if (!onlyLoopFields(answer, ['lines', 'symbols']) || !singleCellLines(answer.lines)) return null;
    const labels = circleClues(pid, view.b, problem);
    const paths = segments(view, false, true);
    return labels && paths && { [pid]: { paths, labels: view.pairs(labels) } };
  });
}

function pathsAndOutlines(view: View) {
  const { b, ctx, indices } = view;
  const { problem, answer } = ctx.puzzle;
  for (const [id, l] of Object.entries(answer.lines)) {
    if (l.id !== id || l.layer !== 'answer' || l.isFree || l.directed !== undefined || l.boundaryClue ||
        l.arrowDirection !== undefined || l.strokeId !== undefined || l.fromX !== undefined || l.fromY !== undefined ||
        l.toX !== undefined || l.toY !== undefined || l.style !== 'solid' ||
        (l.lineTarget !== 'cell' && l.lineTarget !== 'edge' && l.lineTarget !== 'wall')) return null;
  }
  const paths = segments(view);
  const walls = Object.values(answer.lines).filter(l => l.lineTarget !== 'cell');
  const sides = borders(ctx, b, problem)?.resolveLines(walls);
  if (!paths || !sides || sides.some(s => !s.length)) return null;
  const outline = sides.flat();
  if (outline.some(edge => edge.cells.length !== 2)) return null;
  return { paths, borders: outline.map(edge => indices(edge.cells)) };
}

export const curvedata = checklist(view => {
  const { problem, answer } = view.ctx.puzzle;
  if (!onlyLoopFields(answer, ['lines','symbols']) || !singleCellLines(answer.lines)) return null;
  const clues = curveClues(view.b,problem);
  const layout = loopWalls(view.ctx);
  const paths = segments(view,false,true);
  if (!clues || !layout || !paths) return null;
  return { curvedata: { paths, labels: view.pairs(clues.labels), unused: view.indices(clues.unused),
    borders: view.groups(layout.sides), figures: clues.models.map(m => m.figure) } };
});

export const balloon = checklist(view => {
  const { problem, answer } = view.ctx.puzzle;
  if (!onlyLoopFields(answer, ['lines'])) return null;
  const clues = balloonClues(view.b, problem);
  const strokes = pathsAndOutlines(view);
  if (!clues || !strokes) return null;
  return { balloon: { ...strokes, gray: view.indices(clues.gray), labels: view.pairs(clues.labels), separate: clues.separate } };
});

export const pencils = checklist(view => {
  const { problem, answer } = view.ctx.puzzle;
  if (!onlyLoopFields(answer, ['lines', 'symbols'])) return null;
  const clues = pencilClues(view.b, problem, answer);
  const strokes = pathsAndOutlines(view);
  if (!clues || !strokes) return null;
  return { pencils: { ...strokes, tips: view.pairs(clues.tips), labels: view.pairs(clues.labels) } };
});

export const slalom = checklist(view => {
  const { problem, answer } = view.ctx.puzzle;
  if (!onlyLoopFields(answer, ['lines', 'symbols']) || !singleCellLines(answer.lines)) return null;
  const course = slalomCourse(view.b, problem);
  const paths = segments(view, false, true);
  return course && paths && { slalom: { paths, course } };
});

export const bdwalk = checklist(view => {
  const { problem, answer } = view.ctx.puzzle;
  if (!onlyLoopFields(answer, ['lines','symbols']) || !singleCellLines(answer.lines)) return null;
  const layout = buildingClues(view.b, problem);
  const paths = segments(view, false, true);
  return layout && paths && { bdwalk: {
    paths, labels: view.pairs(layout.labels), start: view.indices(layout.start), goal: view.indices(layout.goal),
    unlimited: layout.unlimited,
  } };
});

export const herugolf = checklist(view => {
  const { problem, answer } = view.ctx.puzzle;
  if (!onlyLoopFields(answer, ['lines','symbols']) || !singleCellLines(answer.lines)) return null;
  const layout = golfClues(view.b, problem);
  const paths = segments(view, false, true);
  return layout && paths && { herugolf: {
    paths, labels: view.pairs(layout.labels), water: view.indices(layout.water),
  } };
});

export const castle = checklist(view => {
  const { problem, answer } = view.ctx.puzzle;
  if (!onlyLoopFields(answer, ['lines', 'symbols']) || !singleCellLines(answer.lines)) return null;
  const walls = castleClues(view.b, problem);
  const paths = segments(view, false, true);
  return paths && walls && { castle: { paths, walls: view.pairs(walls) } };
});

export const loopsp = checklist(view => {
  const { problem, answer } = view.ctx.puzzle;
  if (!onlyLoopFields(answer, ['lines', 'symbols']) || !singleCellLines(answer.lines)) return null;
  const layout = pipeClues(view.b, problem);
  const paths = segments(view, false, true);
  return layout && paths && { loopsp: { paths, circles: view.pairs(layout.circles), pipes: view.pairs(layout.pipes) } };
});

function boxMoves(view: View) {
  const { problem, answer } = view.ctx.puzzle;
  if (!onlyLoopFields(answer, ['lines', 'symbols']) || !singleCellLines(answer.lines)) return null;
  const clues = boxClues(view.b, problem);
  const paths = segments(view, false, true);
  return paths && clues && { yajisoko: {
    paths, boxes: view.indices(clues.boxes), walls: view.indices(clues.walls), arrows: view.pairs(clues.arrows),
  } };
}

export const yajisoko = checklist(boxMoves);

export function boxArrivals(ctx: LitsContext) {
  return cellReport(ctx, boxMoves)?.arrivals;
}

export const firefly = checklist(view => {
  const { problem, answer } = view.ctx.puzzle;
  if (!onlyLoopFields(answer, ['lines', 'symbols']) || !singleCellLines(answer.lines)) return null;
  const clues = directedClues('firefly', view.b, problem);
  const paths = segments(view, false, true);
  return paths && clues && { firefly: { paths, clues: view.pairs(clues) } };
});

export const hebiichigo = checklist(view => {
  const { problem, answer } = view.ctx.puzzle;
  if (!onlyLoopFields(answer, ['numbers']) || !plainCellNumbers(answer, 'answer')) return null;
  const clues = directedClues('hebiichigo', view.b, problem);
  const entries = numbers(cellLabels(view.b, answer), /^[1-5]$/);
  if (!clues || !entries || entries.size !== Object.keys(answer.numbers).length) return null;
  return { hebiichigo: { clues: view.pairs(clues), entries: view.pairs(entries) } };
});

function singleCellLines(lines: View['ctx']['puzzle']['answer']['lines']) {
  return Object.entries(lines).every(([id, line]) => id === line.id && line.layer === 'answer' &&
    !line.isFree && !line.directed && !line.boundaryClue && line.lineTarget === 'cell');
}

function antMoves(view: View) {
  const { problem, answer } = view.ctx.puzzle;
  if (!onlyLoopFields(answer, ['lines', 'symbols', 'numbers']) || !plainCellNumbers(answer, 'answer') ||
      !singleCellLines(answer.lines)) return null;
  const given = circleClues('armyants', view.b, problem);
  const entries = numbers(cellLabels(view.b, answer), /^[1-9]\d{0,3}$/);
  const paths = segments(view, false, true);
  const layout = loopWalls(view.ctx);
  if (!given || !entries || !paths || !layout || entries.size !== Object.keys(answer.numbers).length) return null;
  return { armyants: { paths, walls: view.groups(layout.sides), given: view.pairs(given), entries: view.pairs(entries) } };
}

export const armyants = checklist(antMoves);
export function antArrivals(ctx: LitsContext) {
  const result = cellReport(ctx, antMoves);
  return result ? result.arrivals ?? new Map<string, number>() : null;
}

export const timebomb = circlePaths('timebomb');
export const coffeemilk = circlePaths('coffeemilk');
export const mintonette = circlePaths('mintonette');

export const keywest = checklist(view => {
  const { b, ctx: { puzzle } } = view;
  if (!plainCellNumbers(puzzle.problem, 'problem') || !plainCellNumbers(puzzle.answer, 'answer')) return null;
  const given = numbers(cellLabels(b, puzzle.problem), /^[0-4]$/);
  const entries = numbers(cellLabels(b, puzzle.answer), /^[0-4]$/);
  const paths = segments(view);
  return given && entries && paths && {
    keywest: { paths, given: view.pairs(given), entries: view.pairs(entries) },
  };
});

export const nuriloop = checklist(view => {
  if (!plainCellNumbers(view.ctx.puzzle.problem, 'problem')) return null;
  const labels = numbers(cellLabels(view.b, view.ctx.puzzle.problem), /^(?:[1-9]\d*|\?)$/);
  const paths = segments(view);
  return labels && paths && { nuriloop: { paths, labels: view.pairs(labels) } };
});

const edgeChecklist = (forest: boolean): Checklist => ctx => {
  if (forest && !plainCellNumbers(ctx.puzzle.problem, 'problem')) return null;
  const board = slitherlinkBoard(ctx, forest);
  if (!board) return null;
  const vertices = slots(board.neighbors.keys());
  const cells = slots(board.cells.keys());
  const edges = slots(new Set(Array.from(board.cells.values()).flatMap(cell => cell.edges)));
  if (!vertices || !cells || !edges) return null;
  const clues = [];
  for (const clue of Object.values(ctx.puzzle.problem.numbers)) {
    if (board.excluded.has(clue.cellId)) continue;
    const i = cells.byId.get(clue.cellId);
    const n = Number(clue.value);
    if (forest && (i === undefined || !/^[0-4?]$/.test(clue.value))) return null;
    if (i === undefined) clues.push(null);
    else if (clue.value === '?') clues.push([i, null]);
    else if (/^\d+$/.test(clue.value) && Number.isSafeInteger(n)) clues.push([i, n]);
    else clues.push(null);
  }
  const data = {
    vertices: Array.from(board.neighbors.values(), ids => Array.from(ids, id => vertices.byId.get(id))),
    boundaries: Array.from(board.cells.values(), c => Array.from(new Set(c.edges), id => edges.byId.get(id))),
    drawn: Array.from(board.drawn, id => edges.byId.get(id)),
    clues,
  };
  const request = forest ? { litherslink: data } : { slitherlink: data };
  return report(request, name => name === 'checkdir4BorderEdge' || name === 'litherCounts'
    ? cells : vertices)?.checks ?? null;
};

export const slitherlink = edgeChecklist(false);
export const litherslink = edgeChecklist(true);
