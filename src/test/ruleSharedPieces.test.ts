import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { validList, readListInput } from '../constraints/helpers/boardLists';
import { illustratedLists } from '../constraints/helpers/illustratedLists';
import { whitePieceItem, whitePieceName, pieceItem, pieceName } from '../rule-kit/pieceStock';
import { lattice } from '../constraints/helpers/lattice';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const constraints: Constraint[] = [
  { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:grey' },
  { type: 'rule', rule: { type: 'placement', operator: 'white-pentominoes' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'cells', geometry: 'twins' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'tool', tool: 'tapa:panel' },
];
const pos = [0, 6].flatMap(left => Array.from({ length: 25 },
  (_, i) => [Math.floor(i / 5), left + i % 5]));
const reserved = { k: 'grey', c: [0, 6, 19, 20, 24, 28, 29, 32, 34, 37, 45], v: 0 };
const pieces = ['T', 'F', 'U', 'P'];
const panels = pieces.map(whitePieceItem);
const strip = { topo: 'cells', size: 5, h: 5, w: 11, m: 'shade', params: [], items: [reserved, ...panels], pos,
  clues: [[0, [1]], [6, [4]], [19, [2]], [20, [1]], [24, [0]], [28, [0]], [29, [0]], [37, [1]]] };
const plan = boardPlan(constraints)!;
const sample = ringSample(strip, plan);
const program = { ...base, constraints, board: boardPlan(constraints, sample),
  collection: { no: 1, category: 'test', author: 'A' } };
const open = () => createProgramSession(program, 'Unnamed', true).store;
const file = (store: ReturnType<typeof open>) =>
  ringProblem(constraints, programRequest(program, store.getState(), 'check').puzzle);

const view = (store: ReturnType<typeof open>) => {
  const state = store.getState();
  return lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' })!;
};

it('matches a shared stock and two independent grids only as a complete set', () => {
  expect(boardPlan(constraints.toReversed())).toEqual(plan);
  expect(plan.bounds.sizes).toEqual([5, 7, 9].map(rows => ({ rows, cols: 2 * rows })));
  expect(plan.list).toBe('pairedPieces');
  expect(plan.background).toBe('reserved');
  expect(plan.partition).toEqual({ down: 1, across: 2 });
  for (const i of [0, 1, 2, 3, 6, 7, 8, 9]) expect(boardPlan(constraints.filter((_, j) => i !== j))).toBeUndefined();
  const other = { type: 'rule', rule: { type: 'placement', operator: 'cover-pentominoes' } } as const;
  expect(boardPlan(constraints.with(2, other))).toBeUndefined();
  const desc = { id: program.doc.id, key: 'other', constraints, modes: 'shade', composite: false,
    shapes: [[7, 7, 15], [5, 5, 11], [9, 9, 19]], paintClues: false };
  expect(exampleFile(program, desc)).toBe('/rule-tapa/data/other.json');
  expect(() => exampleFile(program, { ...desc, shapes: [[5, 5, 10]] })).toThrow();
});

it('accepts the P piece in white and keeps the two panel formats separate', () => {
  expect(illustratedLists.pairedPieces.labels).toHaveLength(12);
  expect(illustratedLists.pentominoes.labels).toHaveLength(11);
  expect(() => pieceItem('P')).toThrow();
  expect(() => pieceName(whitePieceItem('F'))).toThrow();
  expect(() => whitePieceName(pieceItem('F'))).toThrow();
  const tile = whitePieceItem('P'), data = JSON.parse(tile.t);
  expect(data.black).toEqual([[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]]);
  expect(whitePieceName(tile)).toBe('P');
  expect(whitePieceName({ ...tile, t: JSON.stringify({ ...data, black: data.black.toReversed() }) })).toBe('P');
  for (const bad of [{ black: data.black.with(1, [0, 0]) }, { w: 3 }, { title: 'T' }, { title: 'X' },
    { grey: [1] }, { marks: [1] }, { clues: [1] }, { title: '__proto__' }, { marks: null }, { extra: 0 }])
    expect(() => whitePieceName({ ...tile, t: JSON.stringify({ ...data, ...bad }) })).toThrow();
});

it('checks the parity and space required on each side and preserves repeated shapes', () => {
  expect(readListInput('pairedPieces', 'ｐ、p, X, I', 50)).toEqual(['P', 'P', 'X', 'I']);
  expect(readListInput('pentominoes', 'P, T', 50)).toBeUndefined();
  for (const invalid of [[], ['F'], ['F', 'U', 'T'], ['T', 'B'], Array(10).fill('P')])
    expect(validList('pairedPieces', invalid, 50)).toBe(false);
  expect(validList('pairedPieces', Array(8).fill('P'), 50)).toBe(true);
  const store = open(), state = store.getState();
  expect(state.setRuleList(['F'])).toBe(false);
  expect(state.setRuleList(['P', 'P'])).toBe(true);
  expect(file(store).items).toEqual([reserved, whitePieceItem('P'), whitePieceItem('P')]);
  state.undo();
  expect(file(store)).toEqual(strip);
});

it('maps gray sites in both directions without merging unnumbered sites with free cells', () => {
  expect(sample.background?.flatMap((on, i) => on ? [i] : [])).toEqual([0, 8, 9, 11, 17, 19, 27, 34, 40, 44, 45]);
  expect(ringProblem(constraints, sample)).toEqual(strip);
  const gray = (c: number[]) => ({ ...reserved, c });
  const scattered = [...panels, gray(reserved.c.slice(2)), gray([6, 0])];
  expect(ringProblem(constraints, ringSample({ ...strip, items: scattered }, plan))).toEqual(strip);
  for (const items of [panels, [reserved], [reserved, ...panels.slice(1)],
    [...strip.items, gray([0])], [...strip.items, gray([50])], [...strip.items, gray([-1])],
    [gray(reserved.c.slice(1)), ...panels], [{ ...reserved, v: 1 }, ...panels]])
    expect(() => ringSample({ ...strip, items }, plan)).toThrow();
  const store = open(), state = store.getState(), cellId = view(store).cell(1, 7)!.id;
  expect(state.addSurface({ layer: 'answer', cellId, color: '#000000' })).toBe('');
  expect(state.setRingClue(cellId, '1,1')).toBe(true);
  expect(new Map(file(store).clues).get(32)).toEqual([1, 1]);
  expect(state.setRingClue(cellId, '')).toBe(true);
  expect(file(store)).toEqual(strip);
});

it('uses the current cell map even when an old key moves and a vertex has a cell key', () => {
  const store = open(), state = store.getState(), b = view(store);
  const a = b.cell(1, 7)!.id, z = b.cell(0, 1)!.id;
  const shared = state.topology!.vertices.values().next().value!.id;
  const data = state.exportPuzzle();
  const rename = (s: string, from: string, to: string) => s.replaceAll(JSON.stringify(from), JSON.stringify(to));
  expect(state.importPuzzle(rename(rename(data, a, shared), z, '0004'))).toBe(true);
  expect(file(store)).toEqual(strip);
  const mark = (cellId: string) => state.addSurface({ layer: 'problem', color: '#d4d4d4', cellId });
  expect(state.addSurface({ layer: 'answer', color: '#000000', cellId: shared })).toBe('');
  for (const id of [a, 'cell-99-97']) expect(mark(id)).toBe('');
  expect(mark('0004')).toBeTruthy();
  expect(file(store).items![0]).toEqual({ ...reserved, c: [0, 1, ...reserved.c.slice(1)] });
  expect(state.importPuzzle(rename(rename(data, a, 'different'), z, a))).toBe(true);
  expect(state.setRingClue(a, '1')).toBe(true);
  expect(new Map(file(store).clues).get(1)).toEqual([1]);
  expect(new Map(file(store).clues).get(32)).toBeUndefined();
});

it('moves gray sites, numbers and answer layers within each grid when resizing', () => {
  const store = open(), state = store.getState();
  const id = (row: number, col: number) => view(store).cell(row, col)!.id;
  const shade = (col: number) => state.addSurface({ layer: 'answer', cellId: id(0, col), color: '#000000' });
  expect(shade(5)).toBeTruthy();
  state.enterTrial();
  expect(shade(2)).toBeTruthy();
  state.resizeGrid({ rows: 7, cols: 14 });
  const grow = (s: number) => (s >= 25 ? 49 : 0) + Math.floor(s % 25 / 5) * 7 + s % 5;
  expect(file(store).items![0]).toEqual({ ...reserved, c: reserved.c.map(grow) });
  expect(file(store).clues).toEqual(strip.clues.map(([s, digits]) => [grow(Number(s)), digits]));
  expect(Object.values(store.getState().trialStack[0].surfaces)[0].cellId).toBe(id(0, 7));
  expect(state.addSurface({ layer: 'problem', cellId: id(0, 6), color: '#d4d4d4' })).toBeTruthy();
  expect(state.setRingClue(id(6, 13), '3')).toBe(true);
  state.resizeGrid({ rows: 5, cols: 10 });
  expect(file(store)).toEqual(strip);
  expect(Object.values(store.getState().puzzle.answer.surfaces).map(s => s.cellId))
    .toEqual(expect.arrayContaining([id(0, 2), id(0, 5)]));
  state.undo();
  expect(new Map(file(store).clues).get(97)).toEqual([3]);
  state.redo();
  expect(file(store)).toEqual(strip);
});
