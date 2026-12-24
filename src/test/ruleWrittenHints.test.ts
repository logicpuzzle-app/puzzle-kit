import { expect, it } from 'vitest';
import shading from '../../e2e/fixtures/shading-set.json';
import { lattice } from '../constraints/helpers/lattice';
import { readWritten, type WrittenReading } from '../constraints/helpers/writtenClues';
import { boardPlan } from '../rule-kit/boardPlan';
import { clueLabel } from '../rule-kit/answerControls';
import { puzzleKitHost } from '../rule-kit/host';
import { nativeShape } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { exampleFile, ringProblem, ringSample } from '../rule-kit/ringProblem';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import type { Constraint } from '../rule-kit/sets';
import { createEmptyElements } from '../store/slices/elements/state';

const tool = 'tapa:ctext';
const constraints = (operator: string, style?: string): Constraint[] => [
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' }, { type: 'tool', tool },
  { type: 'rule', rule: { type: 'placement', operator } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square', ...(style && { style }) } },
];
const modern = constraints('ordered-colors', 'modern');
const board = boardPlan(modern)!;
const [renamed] = readRuleRuntime(shading, puzzleKitHost).programs;
const entry = { ...renamed, constraints: modern, board, collection: { no: 1, category: 'test', author: 'A' } };
const item = { k: 'ctext', v: 0, c: [2], t: '08' };
const puzzle = { topo: 'square', m: 'shade', h: 6, size: 6, w: 6, cs: 'modern', clues: [], items: [item], params: [] };

it('installs one written reading by its constraints and preserves each symbol', () => {
  const cases: [WrittenReading, string | undefined, string, string, string[]][] = [
    ['ordered-colors', 'modern', '２１・１２.１１', '21·12·11', ['8', '11·22', '10·16', '11·17']],
    ['clue-arithmetic', undefined, '/３/２', '÷3/2', ['÷3/0', '×1/2', '3/2', '1', '-']],
    ['hint-parity', 'oddeven', '奇偶奇', '奇偶奇', ['1', '偶奇奇偶偶']],
    ['substitute-letters', 'letters', 'Gta', 'GTA', ['X', 'ZZ', 'LOGIC']],
    ['roman-numerals', undefined, 'viIi', 'VIII', ['IX', 'VV', 'IIIIIII']],
    ['powers', 'power', '２＾１＾１', '2^1^1', ['00', '0^0', '0^0^2', '1^', '1^2^3^4^5']],
  ];
  for (const [operator, style, raw, expected, invalid] of cases) {
    expect(readWritten(raw, operator)).toBe(expected);
    for (const text of ['', ...invalid]) expect(readWritten(text, operator)).toBeNull();
    const rules = constraints(operator, style).reverse();
    const plan = boardPlan(rules)!;
    expect(plan).toMatchObject({ ring: operator, numberClues: 'white' });
    expect(clueLabel(tool, plan)).toBe('ruleDb.written.' + operator);
    expect(nativeShape(rules)?.tools).toEqual(new Set([tool]));
    const data = { ...puzzle, cs: style, items: [{ ...item, t: expected }] };
    expect(ringProblem(rules, ringSample(data, plan))).toEqual(data);
  }
  const mixed: Constraint[] = [...constraints('roman-numerals').filter(c => c.type !== 'tool'),
    { type: 'tool', tool: 'ring-runs' }, { type: 'rule', rule: { type: 'ringRuns' } }, { type: 'rule', rule: { type: 'whiteClues' } }];
  for (const cs of [mixed, constraints('other'), constraints('powers'), constraints('powers', 'modern'),
    modern.slice(1), [...modern, modern[3]], modern.filter(c => c.type !== 'tool'),
    [...modern, { type: 'tool' as const, tool: 'ring-runs' }]]) expect(boardPlan(cs)).toBeUndefined();
});

it('keeps leading zeroes, rejects conflicting records and checks the shape list before fetching', () => {
  const sample = ringSample(puzzle, board);
  expect(sample.cells[2]).toBe('text:08');
  expect(ringProblem(modern, sample)).toEqual(puzzle);
  const description = { id: entry.doc.id, constraints: modern, key: 'file', modes: 'shade', paintClues: true,
    composite: false, shapes: [[8, 8, 8], [6, 6, 6], [10, 10, 10]] };
  expect(exampleFile(entry, description)).toBe('/rule-tapa/data/file.json');
  for (const shapes of [[], [[8, 8, 8]], [[8, 8, 8], [6, 6, 6], [10, 9, 10]], [...description.shapes, [4, 4, 4]]])
    expect(() => exampleFile(entry, { ...description, shapes })).toThrow();
  expect(() => exampleFile(entry, { ...description, paintClues: false })).toThrow();
  for (const change of [{ cs: undefined }, { pc: 1 }, { clues: [[2, [8]]] }, { w: 8 }, { h: 7, w: 7, size: 7 },
    { items: [item, item] }, ...[{ k: 'region' }, { v: 1 }, { c: [2, 3] }, { c: [-1] }, { c: [36] },
      { t: '1' }, { t: '０８' }, { t: 8 }, { x: true }].map(delta => ({ items: [{ ...item, ...delta }] }))])
    expect(() => ringSample({ ...puzzle, ...change }, board)).toThrow();
  for (const value of ['seq:08', 'text:8', 'text:１１·１３·１１', 8])
    expect(() => ringProblem(modern, { ...sample, cells: [value, ...sample.cells.slice(1)] })).toThrow();
});

it('resolves a written hint from current cell metadata even when a vertex has the same key', () => {
  const { store } = createProgramSession(entry, 'Renamed');
  const state = store.getState();
  expect(state.useTopology).toBe(true);
  const cells = lattice({ ...state, referenceMode: 'topology' })!;
  const a = cells.cell(0, 0)!.id, b = cells.cell(1, 2)!.id;
  const vertex = state.topology!.vertices.values().next().value!.id;
  const original = state.exportPuzzle();
  const replace = (file: string, from: string, to: string) => file.replaceAll(JSON.stringify(from), JSON.stringify(to));
  const run = (file: string, cellId: string) => {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const current = store.getState();
    const problem = createEmptyElements();
    problem.numbers.test = { id: 'test', layer: 'problem', value: '08', cellId, color: '#000', position: 'center', size: 'medium' };
    const view = { ...current, puzzle: { problem, answer: createEmptyElements() } };
    return ringProblem(modern, programRequest(modern, view, 'judge').puzzle).items;
  };
  expect(run(original, a)).toEqual([{ ...item, c: [0] }]);
  const renamed = replace(original, a, vertex);
  expect(run(renamed, vertex)).toEqual([{ ...item, c: [0] }]);
  const moved = replace(replace(original, a, '42'), b, vertex);
  expect(run(moved, vertex)).toEqual([{ ...item, c: [10] }]);
  expect(() => run(moved, 'cell-0-0')).toThrow();
});
