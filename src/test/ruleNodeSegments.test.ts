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
import { lattice } from '../constraints/helpers/lattice';
import { clueMeaning } from '../rule-kit/answerControls';
import { readVertexSymbol, segmentLabel, segmentMark, vertexClues, vertexSymbol } from '../utils/vertexClueSymbols';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const constraints: Constraint[] = [
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'action', action: 'cellLine' }, { type: 'output', layer: 'line' },
  { type: 'tool', tool: 'tapa:node' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: { type: 'annotation', operator: 'vertex-connections' } },
];
const item = (r: number, c: number, t = '1,1,2') => ({ k: 'node', c: [r, c], v: 0, t });
const sheet = { topo: 'square', m: 'shade,line', h: 6, w: 6, size: 6, params: [], clues: [],
  items: [item(2, 3), item(4, 4, '0'), item(5, 3, '1,1,1,1')] };
const plan = boardPlan(constraints)!;
const sample = ringSample(sheet, plan);
const program = { ...base, constraints, board: boardPlan(constraints, sample),
  collection: { no: 1, category: 'test', author: 'A' } };

it('combines node clues with both answer layers and no clue in the cells', () => {
  expect(boardPlan([...constraints].reverse())).toEqual(plan);
  expect(plan).toMatchObject({ answer: 'path', path: 'line', cellOrder: 'cell', nodeMode: 'vertex-connections',
    pointCells: true, shade: true });
  expect(plan.vertices).toHaveLength(12);
  expect(clueMeaning('tapa:node', plan)).toEqual({
    label: 'ruleDb.pointGroups', type: 'annotation', operator: 'vertex-connections',
  });
  for (const rule of constraints) expect(boardPlan(constraints.filter(r => r !== rule))).toBeUndefined();
  const extra: Constraint[] = [
    { type: 'tool', tool: 'ring-runs' }, { type: 'rule', rule: { type: 'whiteClues' } },
    { type: 'rule', rule: { type: 'noSquare', color: 'black' } }, constraints.at(-1)!,
  ];
  for (const rule of extra) expect(boardPlan([...constraints, rule])).toBeUndefined();
  const { store } = createProgramSession(program, 'Sample', true);
  const s = store.getState();
  expect(s.workspacePointCells).toBe(true);
  const first = lattice({ ...s, referenceMode: 'topology' })!.cell(0, 0)!.id;
  expect(s.setRingClue(first, '0')).toBe(false);
});

it('preserves all partitions of up to four points, with zero distinct from empty input', () => {
  const names = vertexClues.map(c => vertexSymbol(c));
  expect(new Set(names).size).toBe(names.length);
  expect(names.map(readVertexSymbol)).toEqual(vertexClues);
  expect(segmentLabel(0)).toBeUndefined();
  expect(segmentLabel('turn-0')).toBeUndefined();
  const labels = ['0', '1', '2', '3', '4', '1,1', '1,2', '1,3', '2,2', '1,1,1', '1,1,2', '1,1,1,1'];
  expect(plan.vertices.map(segmentLabel)).toEqual(labels);
  expect(labels.map(segmentMark)).toEqual(plan.vertices);
  const items = labels.map((label, i) => item(Math.floor(i / 4) + 1, (i % 4) + 1, label));
  const input = { ...sheet, items };
  expect(ringProblem(constraints, ringSample({ ...input, items: items.toReversed() }, plan))).toEqual(input);
  const empty = ringSample({ ...sheet, items: [] }, plan);
  expect(ringProblem(constraints, empty).items).toEqual([]);
  expect(empty.vertexClues?.every(v => v === null)).toBe(true);
});

it('rejects contradictory node data, cell clues, wrong modes and out-of-range vertices', () => {
  const bad = ['', '3,1', '1,1,3', '0,0', '01', '-1', '5', '1,', '1.1', '2,2,2', '1,1,1,1,1'];
  const valid = item(1, 2, '3');
  for (const entry of [...bad.map(t => item(1, 2, t)), item(1, 0), item(-1, 2), item(2, 6), item(1, 2.5),
    { ...valid, v: 3 }, { ...valid, t: 3 }, { ...valid, k: 'edge' }, { ...valid, other: 0 }, { ...valid, c: [1] }])
    expect(() => ringSample({ ...sheet, items: [entry] }, plan)).toThrow();
  for (const change of [{ clues: [[3, [1]]] }, { items: [valid, valid] }, { pc: 1 }, { params: [1] },
    { cs: 'turns' }, { m: 'shade' }, { h: 7, w: 7, size: 7 }, { w: 5 }])
    expect(() => ringSample({ ...sheet, ...change }, plan)).toThrow();
  const description = { id: program.doc.id, key: 'source_file', constraints, modes: 'shade,line', composite: false,
    paintClues: true, shapes: [[8, 8, 8], [6, 6, 6], [5, 5, 5]] };
  expect(exampleFile(program, description)).toBe('/rule-tapa/data/source_file.json');
  expect(() => exampleFile(program, { ...description, shapes: [[6, 6, 6]] })).toThrow();
});

it('resolves a vertex through the live board, including renamed, moved and colliding keys', () => {
  const { store } = createProgramSession(program, 'Independent title', true);
  const saved = store.getState();
  const rows = vertexRows(saved.grid, saved);
  const [original, alternative] = [rows[2][3], rows[3][2]];
  const cell = lattice({ ...saved, referenceMode: 'topology' })!.cell(0, 1)!.id;
  const replace = (file: string, from: string, to: string) => file.replaceAll(JSON.stringify(from), JSON.stringify(to));
  const file = saved.exportPuzzle();
  const renamed = replace(file, original, cell);
  const moved = replace(replace(file, original, 'arbitrary'), alternative, cell);
  function read(serialized: string, id: string) {
    expect(store.getState().importPuzzle(serialized)).toBe(true);
    const problem = createEmptyElements();
    const state = { ...store.getState(), currentSchemaId: null, puzzle: { problem, answer: createEmptyElements() } };
    const symbol = { id: 'given', cellId: id, pointType: 'vertex', symbolType: vertexSymbol(segmentMark('1,1,2')!),
      layer: 'problem', size: 'large', color: '#000', rotation: 0 } as const;
    problem.symbols.given = symbol;
    const query = () => programRequest(constraints, state, 'check').puzzle;
    const { items } = ringProblem(constraints, query());
    problem.symbols.again = { ...symbol, id: 'again' };
    expect(query).toThrow();
    delete problem.symbols.again;
    for (const change of [{ pointType: 'cell' as const }, { layer: 'answer' as const },
      { cellId: 'vertex-99-97' }, { symbolType: vertexSymbol(0) }, { symbolType: vertexSymbol('turn-0') }, { symbolType: vertexSymbol('center') }]) {
      problem.symbols.given = { ...symbol, ...change };
      expect(query).toThrow();
    }
    return items;
  }
  expect(read(file, original)).toEqual([item(2, 3)]);
  expect(read(renamed, cell)).toEqual([item(2, 3)]);
  expect(read(moved, cell)).toEqual([item(3, 2)]);
});
