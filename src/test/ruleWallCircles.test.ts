import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { grayClueColor } from '../constraints/helpers/cellBackground';
import { lattice } from '../constraints/helpers/lattice';
import { readRingInput } from '../constraints/helpers/runValues';
import { createEmptyElements } from '../store/slices/elements/state';
import { clueMeaning } from '../rule-kit/answerControls';
import { answerInputs } from '../rule-kit/answerPlan';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import type { Constraint } from '../rule-kit/sets';
import { solverBoard } from '../rule-kit/solverBoard';

const rules: Constraint[] = [
  { type: 'action', action: 'shade' }, { type: 'action', action: 'cellValue' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: { type: 'readClue', operator: 'circle-counts' } },
  { type: 'rule', rule: { type: 'annotation', operator: 'black-or-white' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'output', layer: 'value' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'tapa:grey' }, { type: 'tool', tool: 'ring-runs' },
];
const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const gray = { k: 'grey', v: 0, c: [5] };
const sheet = { topo: 'square', h: 3, w: 4, size: 3, clues: [[5, [0, 0, 0]]], items: [gray], params: [], m: 'shade,grey' };
const plan = boardPlan(rules)!;
const sample = ringSample(sheet, plan);
const session = () => createProgramSession({ ...base, constraints: rules, board: boardPlan(rules, sample) }, 'Renamed', true);
const white = { symbolType: 'circle', layer: 'answer', pointType: 'cell', rotation: 0, size: 'large', color: '#000000' } as const;

it('compiles a circle answer with an independent clue background from the two operators', () => {
  expect(boardPlan([...rules].reverse())).toEqual(plan);
  expect(answerInputs(plan)).toEqual({ cells: 'symbols' });
  expect(clueMeaning('tapa:grey', plan)).toMatchObject({ operator: 'circle-counts' });
  expect(ringProblem(rules, sample)).toEqual(sheet);
  expect(boardPlan(rules.filter(c => c.type !== 'tool' || c.tool !== 'tapa:grey'))).toBeUndefined();
  expect(boardPlan(rules.map(c => c.type === 'rule' && c.rule.type === 'readClue' ?
    { ...c, rule: { ...c.rule, operator: 'one-of-two-colors' } } : c))).toBeUndefined();
  expect(boardPlan([...rules, { type: 'rule', rule: { type: 'connected', color: 'black' } }])).toBeUndefined();
  for (const items of [[gray, gray], [{ ...gray, c: [0] }], [{ ...gray, c: ['5'] }], [{ ...gray, c: [12] }]]) {
    expect(() => ringSample({ ...sheet, items }, plan)).toThrow();
  }
  expect(boardPlan(rules, { ...sample, cells: Array(12).fill(null) })?.sample).toBeUndefined();
});

it('matches the entry limits to the counts on every alternating eight-cell ring', () => {
  const possible = new Set<string>();
  for (let bits = 1; bits < 256; bits++) {
    const ring = Array.from({ length: 8 }, (_, i) => bits & (1 << i) ? i % 2 ? 'B' : 'W' : ' ');
    const gap = ring.indexOf(' ');
    const around = gap === -1 ? ring : [...ring.slice(gap), ...ring.slice(0, gap)];
    const runs = around.join('').trim().split(/ +/);
    const counts = runs.map(run => run.replaceAll('W', '').length);
    possible.add(counts.sort().join(','));
  }
  const tryCounts = (digits: number[]) => {
    const key = digits.join(',');
    expect(!!readRingInput(key, 'circle-counts'), key).toBe(possible.has(key));
    if (digits.length < 4) for (let n = digits.at(-1) ?? 0; n <= 4; n++) tryCounts([...digits, n]);
  };
  tryCounts([]);
  expect(readRingInput('１、０、０', 'circle-counts')).toEqual([1, 0, 0]);
  expect(readRingInput('０、０、０', 'runs')).toBeNull();
  for (const raw of ['0,0,0,0,0', '1,0,2', '0,4', '?', '5', '1+']) expect(readRingInput(raw, 'circle-counts')).toBeNull();
});

it('makes a new clue replace an answer circle and deletes the background with the last digit', () => {
  const { store } = session();
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const from = b.cell(0, 0)!.id, center = b.cell(1, 1)!.id;
  const send = () => programRequest(rules, store.getState(), 'check');
  expect(state.addSurface({ cellId: from, layer: 'problem', color: grayClueColor })).toBe('');
  expect(state.setRingClue(center, '')).toBe(true);
  expect(send().puzzle.background?.some(Boolean)).toBe(false);
  state.undo();
  expect(send().puzzle).toEqual(sample);
  state.setActiveLayer('answer');
  expect(state.addSymbol({ ...white, cellId: center })).toBe('');
  expect(state.addSymbol({ ...white, cellId: from })).toBeTruthy();
  expect(send().state).toMatchObject({ value: [2, ...Array(11).fill(null)], shade: [1, ...Array(11).fill(null)] });
  state.setActiveLayer('problem');
  expect(state.setRingClue(from, '1')).toBe(true);
  expect(store.getState().puzzle.answer.symbols).toEqual({});
  state.undo();
  expect(Object.values(store.getState().puzzle.answer.symbols)).toMatchObject([{ cellId: from, symbolType: 'circle' }]);
  const next = store.getState();
  const extra = { id: 'missing', cellId: from, color: grayClueColor, layer: 'problem' as const };
  const problem = { ...next.puzzle.problem, surfaces: { missing: extra } };
  expect(() => programRequest(rules, { ...next, puzzle: { ...next.puzzle, problem } }, 'judge')).toThrow();
});

it('distinguishes a white circle from an empty cell and restores both colors to scoped symbols', () => {
  const { store } = session();
  const view = solverBoard(store.getState());
  const { result } = prepareRuleBoard(rules, view.grid, view.problem);
  const value = [2, 1, ...Array(10).fill(0)], shade = value.map(v => Number(v > 0));
  const answer = view.result(result({ status: 'unique', facts: { shade, value } })).answer!;
  expect(Object.values(answer.symbols).map(s => s.symbolType).sort()).toEqual(['circle', 'circle-filled']);
  expect(answer.surfaces).toEqual({});
  expect(answer.numbers).toEqual({});
  const state = store.getState();
  const ask = () => programRequest(rules, { ...state, puzzle: { ...state.puzzle, answer } }, 'judge').state;
  expect(ask()).toEqual({ value, shade });
  const [first] = Object.values(answer.symbols);
  first.pointType = 'vertex';
  expect(ask).toThrow();
  first.pointType = 'cell';
  first.symbolType = 'star-filled';
  expect(ask).toThrow();
  expect(() => result({ status: 'unique', facts: { shade: [0, ...shade.slice(1)], value } })).toThrow();
});

it('locates the current cell independently of its key and of vertices with the same key', () => {
  const { store } = session();
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const a = b.cell(0, 0)!.id, z = b.cell(2, 3)!.id, shared = state.topology!.vertices.values().next().value!.id;
  const file = state.exportPuzzle();
  const rename = (s: string, from: string, to: string) => s.replaceAll(JSON.stringify(from), JSON.stringify(to));
  const read = (raw: string, cellId: string) => {
    expect(store.getState().importPuzzle(raw)).toBe(true);
    const answer = createEmptyElements();
    answer.symbols.one = { ...white, cellId, id: 'one' };
    const board = { ...store.getState(), puzzle: { problem: createEmptyElements(), answer } };
    const ask = () => programRequest(rules, board, 'judge').state;
    const sent = ask();
    answer.symbols.two = { ...white, cellId, id: 'two' };
    expect(ask).toThrow();
    return sent;
  };
  expect(read(rename(file, a, shared), shared)).toEqual(read(file, a));
  const moved = rename(rename(file, a, 'replacement'), z, shared);
  expect(read(moved, shared)).toEqual({ value: [...Array(11).fill(0), 2], shade: [...Array(11).fill(0), 1] });
  expect(() => read(moved, a)).toThrow();
  expect(() => read(moved, 'cell_0_0')).toThrow();
});
