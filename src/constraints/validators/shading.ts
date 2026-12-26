import { blackCells, cellLabels, digits } from '../helpers/lattice';
import { getLitsRooms } from '../helpers/lits';
import { partitionRooms } from '../helpers/rooms';
import { outsideClues, ringClues } from '../helpers/runClues';
import { checklist, circles, numbers, runValues, type Project, type View } from './projection';

export const shade = checklist(({ b, ctx, indices }) => {
  const black = blackCells(b, ctx.puzzle.answer);
  return black && { shade: { black: indices(black) } };
});

function roomData({ b, ctx, indices, groups }: View) {
  const black = blackCells(b, ctx.puzzle.answer);
  const parts = partitionRooms(ctx);
  return black && parts && { black: indices(black), rooms: groups(parts.rooms.values()) };
}
export const roomShading: Project = view => {
  const rooms = roomData(view);
  return rooms && { rooms };
};
export const rooms = checklist(roomShading);
export const roomClues = checklist(view => {
  const part = roomData(view);
  const labels = numbers(cellLabels(view.b, view.ctx.puzzle.problem), /^(?:0|[1-9]\d*|\?)$/);
  return part && labels && { roomClues: { ...part, labels: view.pairs(labels) } };
});

// Preserve the original LITS and Nurimisaki palette. A dot is a note.
function strictShades({ ctx, b, indices }: View) {
  const black = new Set<string>();
  for (const s of Object.values(ctx.puzzle.answer.surfaces)) {
    if (s.displayMode === 'dot' || !['#000000', '#444444', '#808080'].includes(s.color) || b.excluded.has(s.cellId)) continue;
    black.add(s.cellId);
  }
  return indices(black);
}

export const litsShading: Project = view => {
  const rooms = getLitsRooms(view.ctx, view.b);
  return rooms && { lits: { rooms: view.groups(rooms.values()), black: strictShades(view) } };
};
export const lits = checklist(litsShading);

export const cbanana = checklist(({ b, ctx, indices, pairs }) => {
  const black = blackCells(b, ctx.puzzle.answer);
  const clues = cellLabels(b, ctx.puzzle.problem);
  // Invalid text is a per-clue stop, not a reason to hide an earlier size error.
  const labels = clues && pairs(clues).map(([i, text]) => [i,
    text === '?' ? -1 : /^[1-9]\d*$/.test(text) && Number.isSafeInteger(Number(text)) ? Number(text) : 0]);
  return black && { cbanana: { black: indices(black), labels } };
});

export const hitori = checklist(({ b, ctx, indices, pairs }) => {
  const black = blackCells(b, ctx.puzzle.answer);
  const labels = digits(b, ctx.puzzle.problem);
  return black && labels && { hitori: { black: indices(black), labels: pairs(labels) } };
});

export const nurikabe = checklist(({ b, ctx, indices, pairs }) => {
  const black = blackCells(b, ctx.puzzle.answer);
  const fixed = blackCells(b, ctx.puzzle.problem);
  const labels = numbers(cellLabels(b, ctx.puzzle.problem), /^(?:[1-9]\d*|\?)$/);
  if (!black || !fixed || !labels) return null;
  for (const id of fixed) black.add(id);
  return { nurikabe: { black: indices(black), labels: pairs(labels) } };
});

export const nurimisaki = checklist(view => {
  const labels: [number, number][] = [];
  for (const clue of Object.values(view.ctx.puzzle.problem.numbers)) {
    if (view.b.excluded.has(clue.cellId)) continue;
    const value = parseInt(clue.value, 10);
    labels.push([view.index(clue.cellId), Number.isSafeInteger(value) && value > 0 ? value : -1]);
  }
  return { nurimisaki: { black: strictShades(view), labels } };
});

export const tapa = checklist(({ b, ctx, indices, index }) => {
  const black = blackCells(b, ctx.puzzle.answer);
  const labels = cellLabels(b, ctx.puzzle.problem);
  const clues = labels && ringClues(b, labels, ctx.puzzle.problem);
  return black && clues && { tapa: { black: indices(black), clues: Array.from(clues, ([id, v]) => [index(id), runValues(v)]) } };
});

export const nonogram = checklist(({ b, ctx, indices }) => {
  const black = blackCells(b, ctx.puzzle.answer);
  const clues = outsideClues(ctx.puzzle.problem, 'outside-runs', b.h, b.w);
  if (!black || !clues) return null;
  const rows = b.rows.map((_, i) => runValues(clues.row.get(i) ?? []));
  const cols = b.columns.map((_, i) => runValues(clues.column.get(i) ?? []));
  return { nonogram: { black: indices(black), rows, cols } };
});

export const lighting: Project = view => {
  const { ctx, b, indices, pairs } = view;
  const walls = blackCells(b, ctx.puzzle.problem);
  const labels = numbers(cellLabels(b, ctx.puzzle.problem), /^[0-4?]$/);
  const lamps = circles(view);
  return walls && labels && lamps && { akari: { walls: indices(walls), lamps: indices(lamps), labels: pairs(labels) } };
};
export const akari = checklist(lighting);
