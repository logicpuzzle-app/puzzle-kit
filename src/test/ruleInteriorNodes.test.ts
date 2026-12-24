import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { createEmptyElements } from '../store/slices/elements/state';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { programRequest } from '../rule-kit/programCheck';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import { vertexRows } from '../rule-kit/vertexClues';
import { vertexSymbol } from '../utils/vertexClueSymbols';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const rules = (operator = 'corner-count', style = operator === 'corner-count' ? 'turns' : ''): Constraint[] => [
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'tapa:node' }, { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square', ...(style && { style }) } },
  { type: 'rule', rule: { type: 'placement', operator } },
];
const item = (y: number, x: number, v = 0, t = String(v)) => ({ k: 'node', c: [y, x], v, t });
const square = (items: unknown[], size = 6) => ({
  topo: 'square', m: 'shade', h: size, w: size, size, params: [], clues: [[1, [3]]], items,
});
const sheet = { ...square([item(2, 3), item(4, 1, 3)]), cs: 'turns' };
const constraints = rules();
const plan = boardPlan(constraints)!;
const sample = ringSample(sheet, plan);
const program = { ...base, constraints, board: boardPlan(constraints, sample),
  collection: { no: 1, category: 'test', author: 'A' } };

it('matches an additional input by tool, reading and style independently of title or order', () => {
  expect(boardPlan([...constraints].reverse())?.vertices).toEqual(['turn-0', 'turn-1', 'turn-2', 'turn-3']);
  for (const bad of [rules('corner-count', ''), rules('point-reflections', 'turns'), rules('equal-pairs'),
    constraints.slice(0, -1), [...constraints, ...constraints.slice(-1)],
    constraints.filter(c => c.type !== 'rule' || c.rule.type !== 'noSquare'),
    constraints.filter(c => c.type !== 'rule' || c.rule.type !== 'whiteClues'),
    constraints.filter(c => c.type !== 'tool' || c.tool !== 'tapa:node')]) expect(boardPlan(bad)).toBeUndefined();
  const symmetry = rules('point-reflections');
  const dots = boardPlan(symmetry)!;
  expect(dots.vertices).toEqual(['center']);
  expect(dots.bounds.squareSides).toEqual([6, 8, 10]);
  const puzzle = square([item(3, 1, 0, '●')], 10);
  expect(ringProblem(symmetry, ringSample(puzzle, dots))).toEqual(puzzle);
  expect(() => ringSample({ ...puzzle, cs: 'turns' }, dots)).toThrow();
  expect(() => ringSample(square([item(2, 3, 0, '●')], 5), dots)).toThrow();
  expect(() => ringSample(square([item(2, 3)]), dots)).toThrow();
  expect(() => ringSample(square([item(2, 3, 1, '●')]), dots)).toThrow();
});

it('uses the same supported sides for editing, collection metadata and file import', () => {
  expect(plan.bounds.squareSides).toEqual([5, 6, 8]);
  const description = { id: program.doc.id, key: 'source_file', constraints, modes: 'shade', composite: false,
    paintClues: false, shapes: [[8, 8, 8], [6, 6, 6], [5, 5, 5]] };
  expect(exampleFile(program, description)).toBe('/rule-tapa/data/source_file.json');
  for (const invalid of [{ paintClues: true }, { shapes: [[6, 6, 6]] }, { shapes: [[5, 5, 5], [6, 6, 6], [8, 7, 8]] }])
    expect(() => exampleFile(program, { ...description, ...invalid })).toThrow();
  const { store } = createProgramSession(program, 'Arbitrary', true);
  const state = store.getState();
  for (const n of [4, 7, 10]) {
    state.resizeGrid({ rows: n, cols: n });
    expect(store.getState().grid).toEqual(state.grid);
    expect(() => ringSample({ ...sheet, h: n, size: n, w: n }, plan)).toThrow();
  }
  state.newPuzzle({ rows: 5, cols: 5, gridType: 'square' });
  expect(store.getState().grid).toMatchObject({ rows: 5, cols: 5 });
});

it('preserves a zero, rejects outline and duplicate vertices and keeps the row and column distinct', () => {
  expect(ringProblem(constraints, sample)).toEqual(sheet);
  expect(sample.vertexClues?.filter(Boolean)).toEqual(['turn-0', 'turn-3']);
  expect(sample.vertexClues?.[2 * 7 + 3]).toBe('turn-0');
  for (const bad of [null, {}, item(0, 1), item(1, 6), item(6, 1), item(1, 0), item(1, 1, 0, ''),
    item(1, 1, 2, '0'), item(1, 1, 4), item(1, 1, -1), item(1, 1, .1), item(3.5, 1),
    { ...item(3, 1), extra: 0 }, { ...item(2, 3), k: 'edge' }, { ...item(1, 1), c: ['2', 3] },
    { ...item(2, 3), c: [1, 2, 3] }])
    expect(() => ringSample({ ...sheet, items: [bad] }, plan)).toThrow();
  expect(() => ringSample({ ...sheet, items: [item(2, 3), item(2, 3, 1)] }, plan)).toThrow();
  const frame = [...sample.vertexClues!];
  frame[1] = 'turn-0';
  expect(boardPlan(constraints, { ...sample, vertexClues: frame })?.sample).toBeUndefined();
});

it('resolves a vertex through the live board, including renamed, moved and colliding keys', () => {
  const { store } = createProgramSession(program, 'Independent title', true);
  const saved = store.getState();
  const rows = vertexRows(saved.grid, saved);
  const [original, alternative] = [rows[2][3], rows[3][2]];
  const cell = Object.values(saved.puzzle.problem.numbers)[0].cellId;
  const replace = (file: string, from: string, to: string) => file.replaceAll(JSON.stringify(from), JSON.stringify(to));
  const file = saved.exportPuzzle();
  const renamed = replace(file, original, cell);
  const moved = replace(replace(file, original, 'arbitrary'), alternative, cell);
  function read(serialized: string, id: string) {
    expect(store.getState().importPuzzle(serialized)).toBe(true);
    const problem = createEmptyElements();
    const state = { ...store.getState(), currentSchemaId: null, puzzle: { problem, answer: createEmptyElements() } };
    const symbol = { id: 'given', cellId: id, pointType: 'vertex', symbolType: vertexSymbol('turn-0'),
      layer: 'problem', size: 'large', color: '#000', rotation: 0 } as const;
    problem.symbols.given = symbol;
    const query = () => programRequest(constraints, state, 'check').puzzle;
    const { items } = ringProblem(constraints, query());
    problem.symbols.again = { ...symbol, id: 'again' };
    expect(query).toThrow();
    delete problem.symbols.again;
    for (const change of [{ pointType: 'cell' as const }, { layer: 'answer' as const },
      { cellId: 'vertex-99-97' }, { symbolType: vertexSymbol(0) }, { symbolType: vertexSymbol('center') }]) {
      problem.symbols.given = { ...symbol, ...change };
      expect(query).toThrow();
    }
    return items;
  }
  expect(read(file, original)).toEqual([item(2, 3)]);
  expect(read(renamed, cell)).toEqual([item(2, 3)]);
  expect(read(moved, cell)).toEqual([item(3, 2)]);
});
