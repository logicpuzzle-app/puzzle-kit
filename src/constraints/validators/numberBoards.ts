import { isKakuroSum } from '../../utils/kakuro';
import { blackCells, borders, cellLabels, digits } from '../helpers/lattice';
import { numberRooms } from '../helpers/numberRooms';
import { partitionRooms } from '../helpers/rooms';
import { outsideClues } from '../helpers/runClues';
import { checklist, circles, numbers, type View } from './projection';

function entries({ ctx, b, pairs }: View, question = false) {
  const labels = question ? numbers(cellLabels(b, ctx.puzzle.problem), /^(?:[1-9]\d*|\?)$/) : digits(b, ctx.puzzle.problem);
  const answer = digits(b, ctx.puzzle.answer);
  return labels && answer && { given: pairs(labels), entries: pairs(answer) };
}

export const sudoku = checklist(view => {
  const { b, ctx, indices, groups } = view;
  const unused = blackCells(b, ctx.puzzle.problem);
  const layout = unused && numberRooms(ctx, b, unused);
  const data = entries(view);
  return data && unused && layout && { sudoku: { ...data, rooms: groups(layout.rooms), unused: indices(unused) } };
});

export const simplegako = checklist(view => {
  const data = entries(view);
  return data && { simplegako: data };
});

export const nanro = checklist(view => {
  const data = entries(view, true);
  const parts = partitionRooms(view.ctx);
  const marked = circles(view);
  return data && parts && marked && { nanro: {
    ...data, rooms: view.groups(parts.rooms.values()), circles: view.indices(marked),
  } };
});

export const kakuro = checklist(({ b, ctx, index }) => {
  const outside = outsideClues(ctx.puzzle.problem, 'outside-sum', b.h, b.w);
  if (!outside) return null;
  const sums = [];
  for (const clue of Object.values(ctx.puzzle.problem.clueCells ?? {})) {
    if (b.excluded.has(clue.cellId)) continue;
    if (!isKakuroSum(clue.horizontal) || !isKakuroSum(clue.vertical)) return null;
    sums.push([index(clue.cellId), [clue.horizontal, clue.vertical]]);
  }
  const entries = Object.values(ctx.puzzle.answer.numbers)
    .filter(n => !b.excluded.has(n.cellId))
    .map(n => [index(n.cellId), /^[1-9]$/.test(n.value) ? Number(n.value) : 0]);
  const rows = b.rows.map((_, i) => outside.row.get(i)?.[0] ?? null);
  const cols = b.columns.map((_, i) => outside.column.get(i)?.[0] ?? null);
  return { kakuro: { sums, entries, rows, cols } };
});

function dividers({ ctx, b, indices }: View, layer: 'answer' | 'problem') {
  const lines = borders(ctx, b, ctx.puzzle[layer]);
  if (!lines) return null;
  const result: number[][] = [];
  for (const key of lines.blocked) {
    const edge = lines.between.get(key);
    if (edge?.cells.length !== 2) return null;
    result.push(indices(edge.cells));
  }
  return result;
}

export const shikaku = checklist(view => {
  const borders = dividers(view, 'answer');
  const clues = cellLabels(view.b, view.ctx.puzzle.problem);
  if (!borders || !clues) return null;
  // '?' and '○' are distinct unconstrained annotations. A non-canonical
  // number cannot match a positive area.
  const labels = view.pairs(clues).map(([i, text]) => [i, text === '?' ? -1 : text === '○' ? -2 :
    /^[1-9]\d*$/.test(text) && Number.isSafeInteger(Number(text)) ? Number(text) : 0]);
  return { shikaku: { labels, borders } };
});

export const fillomino = checklist(view => {
  const data = entries(view, true);
  const unused = blackCells(view.b, view.ctx.puzzle.problem);
  const borders = dividers(view, 'answer'), walls = dividers(view, 'problem');
  return data && unused && borders && walls && {
    fillomino: { ...data, unused: view.indices(unused), borders, walls },
  };
});
