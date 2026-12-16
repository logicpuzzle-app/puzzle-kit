import { it, expect } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { readRingInput } from '../constraints/helpers/runValues';
import { createEmptyElements } from '../store/slices/elements/state';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { nativeShape } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const constraints: Constraint[] = [
  { type: 'rule', rule: { type: 'placement', operator: 'optional-hints' } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'tapa:sym' }, { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
];
const item = (slot: number, t: string) => ({ k: 'sym', c: [slot], t, v: 0 });
const input = { topo: 'square', m: 'shade', w: 3, h: 2, size: 2, params: [], clues: [],
  items: [item(0, '1·2·2'), item(2, '0'), item(3, '8'), item(5, '1·1·1·1')] };
const plan = boardPlan(constraints)!;
function example() {
  const sample = ringSample({ ...input, pc: 1 }, plan);
  const program = { ...base, constraints, board: boardPlan(constraints, sample) };
  return createProgramSession(program, 'Arbitrary name', true).store;
}

it('uses the run editor and keeps a clue under an answer independent of the title', () => {
  expect(nativeShape(constraints)?.tools).toEqual(new Set(['ring-runs']));
  expect(plan.numberClues).toBeUndefined();
  const store = example();
  const read = () => programRequest(constraints, store.getState(), 'check');
  expect(read().puzzle.cells).toEqual(['seq:1,2,2', null, 'seq:0', 'seq:8', null, 'seq:1,1,1,1']);
  const state = store.getState();
  const { cellId } = Object.values(state.puzzle.problem.numbers).find(n => n.value === '1,2,2')!;
  state.setActiveLayer('answer');
  expect(state.addSurface({ layer: 'answer', color: '#000000', cellId })).toBeTruthy();
  expect(read().state.shade?.[0]).toBe(1);
  expect(ringProblem(constraints, read().puzzle)).toEqual(input);
  state.setActiveLayer('problem');
  expect(state.setRingClue(cellId, '２·１')).toBe(true);
  expect(read().puzzle.cells[0]).toBe('seq:2,1');
  expect(read().state.shade?.[0]).toBe(1);
  state.undo();
  expect(ringProblem(constraints, read().puzzle)).toEqual(input);
});

it('does not reinterpret other placements, numeric tools or a white-only rule as optional runs', () => {
  for (const entry of constraints) expect(boardPlan(constraints.filter(c => c !== entry))).toBeUndefined();
  const extra: Constraint[] = [
    { type: 'rule', rule: { type: 'ringRuns' } }, { type: 'rule', rule: { type: 'whiteClues' } },
    { type: 'tool', tool: 'ring-runs' }, { type: 'rule', rule: { type: 'placement', operator: 'one-per-symbol' } },
  ];
  for (const other of extra) expect(boardPlan([...constraints, other])).toBeUndefined();
  for (const tool of ['ring-runs', 'tapa:ctext', 'tapa:circle'])
    expect(boardPlan(constraints.map(c => c.type === 'tool' ? { ...c, tool } : c))).toBeUndefined();
  for (const operator of ['one-per-symbol', 'equal-attacks', '__proto__', ''])
    expect(boardPlan([{ type: 'rule', rule: { type: 'placement', operator } }, ...constraints.slice(1)])).toBeUndefined();
});

it('enforces canonical slots and run labels at the file boundary, keeping free typing separate', () => {
  expect(readRingInput('1 １,2', 'optional-runs')).toEqual([1, 1, 2]);
  expect(readRingInput('?', 'runs')).toEqual(['?']);
  expect(readRingInput('1·2', 'runs')).toBeNull();
  expect(readRingInput('?', 'optional-runs')).toBeNull();
  const first = item(0, '1'), other = item(2, '3');
  for (const bad of [null, first, {}, { ...other, k: 'ctext' }, { ...other, v: 1 }, { ...other, extra: 1 },
    ...['', '1,2', '１２', '12', '1·0', '0·1', '0·0', '1·1·1·2', '7·1', '9', '1·?', '·1', '1·', '1 ', 3].map(t => ({ ...other, t })),
    ...[[6], [-1], ['2'], [1.5], [1, 3], []].map(c => ({ ...other, c }))])
    expect(() => ringSample({ ...input, pc: 1, items: [first, bad] }, plan)).toThrow();
  for (const bad of [{ pc: false }, { cs: 'text' }, { clues: [[1, [2]]] }, { params: [1] }, { m: 'shade,line' }])
    expect(() => ringSample({ ...input, pc: 1, ...bad }, plan)).toThrow();
});

it('uses the active cell position even when a vertex has the same key', () => {
  const store = example();
  const number = Object.values(store.getState().puzzle.problem.numbers).find(n => n.value === '1,2,2')!;
  const file = JSON.stringify(opaque);
  const renamed = file.replaceAll('"a|b"', '"42"');
  const moved = renamed.replaceAll('"42"', '"swap"').replaceAll('"cell-0-0"', '"42"').replaceAll('"swap"', '"cell-0-0"');
  function read(source: string, cellId: string) {
    expect(store.getState().importPuzzle(source)).toBe(true);
    const problem = createEmptyElements();
    problem.numbers[number.id] = { ...number, cellId };
    const view = { ...store.getState(), currentSchemaId: null, puzzle: { problem, answer: createEmptyElements() } };
    const { puzzle } = programRequest(constraints, view, 'check');
    return ringProblem(constraints, puzzle).items;
  }
  expect(read(file, 'a|b')).toEqual([item(0, '1·2·2')]);
  expect(read(renamed, '42')).toEqual([item(0, '1·2·2')]);
  expect(read(moved, '42')).toEqual([item(1, '1·2·2')]);
  expect(() => read(renamed, 'a|b')).toThrow();
  expect(() => read(file, 'cell-9-9')).toThrow();
});
