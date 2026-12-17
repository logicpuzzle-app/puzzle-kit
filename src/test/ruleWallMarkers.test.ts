import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import { lattice } from '../constraints/helpers/lattice';
import { readRingInput } from '../constraints/helpers/runValues';
import { countFits, validParameters } from '../constraints/helpers/boardCounts';
import { createEmptyElements } from '../store/slices/elements/state';
import { clueMeaning } from '../rule-kit/answerControls';
import { answerInputs } from '../rule-kit/answerPlan';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { solverBoard } from '../rule-kit/solverBoard';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import type { Constraint } from '../rule-kit/sets';

const set = (stars: boolean): Constraint[] => [
  { type: 'action', action: 'shade' }, { type: 'action', action: 'cellValue' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: stars ? { type: 'ringRuns' } : { type: 'readClue', operator: 'weighted-holes' } },
  { type: 'rule', rule: { type: 'annotation', operator: stars ? 'orthogonal-stars' : 'weighted-markers' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'rule', rule: { type: 'connected', color: 'black' } },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'output', layer: 'value' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: stars ? 'param:stars' : 'param:holes' },
  ...stars ? [] : [{ type: 'tool' as const, tool: 'tapa:label' }],
];
const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const label = (n: number, m: number) => ({ k: 'label', c: [], v: 0, t: '各行・各列に' + n + '個　Hは黒' + m + 'マス分' });
const square = { topo: 'square', h: 4, w: 4, size: 4 };
const stars = { ...square, m: 'shade,letter:S', params: [1], items: [], clues: [[0, [1]], [12, [2]], [15, [2]]] };
const holes = { ...square, m: 'shade,letter:H', params: [1, 3], items: [label(1, 3)], clues: [[4, [6]], [6, [12]]] };
const rules = set(true);
function session(star = true) {
  const constraints = set(star);
  const sample = ringSample(star ? stars : holes, boardPlan(constraints)!);
  const board = boardPlan(constraints, sample);
  return createProgramSession({ ...base, constraints, board }, 'Renamed', true);
}

it('requires every operation and maps the line settings to the relevant rule', () => {
  for (const star of [true, false]) {
    const cs = set(star), plan = boardPlan(cs)!;
    expect(boardPlan([...cs].reverse())).toEqual(plan);
    expect(answerInputs(plan)).toEqual({ cells: 'symbols' });
    const sheet = star ? stars : holes;
    expect(ringProblem(cs, ringSample(sheet, plan))).toEqual(sheet);
    expect(() => ringSample(star ? holes : stars, plan)).toThrow();
    for (const c of cs.filter(r => r.type === 'tool' || r.type === 'action' || r.type === 'output'))
      expect(boardPlan(cs.filter(r => r !== c))).toBeUndefined();
    for (const c of cs.filter(r => r.type === 'rule' && ['annotation', 'ringRuns', 'readClue'].includes(r.rule.type)))
      expect(boardPlan(cs.filter(r => r !== c))).toBeUndefined();
  }
  expect(clueMeaning('param:stars', boardPlan(rules))).toMatchObject({ type: 'annotation', operator: 'orthogonal-stars' });
  for (const tool of ['ring-runs', 'param:holes', 'tapa:label'])
    expect(clueMeaning(tool, boardPlan(set(false)))).toMatchObject({ type: 'readClue', operator: 'weighted-holes' });
});

it('validates every parameter and checks the provider label against the full tuple', () => {
  const cs = set(false), plan = boardPlan(cs)!;
  const sample = ringSample(holes, plan);
  expect(ringProblem(cs, { ...sample, lineHoles: 2, holeWeight: 32 })).toEqual({
    ...holes, items: [label(2, 32)], params: [2, 32] });
  for (const data of [{ params: [1] }, { params: [1, 3, 1] }, { params: ['1', 3] }, { params: [1, 0], items: [label(1, 0)] },
    { params: [1, 33], items: [label(1, 33)] }, { params: [5, 3], items: [label(5, 3)] },
    { items: [label(1, 2)] }, { items: [label(2, 3)] }, { items: [{ ...label(1, 3), c: [4] }] }, { items: [] },
    { size: 8, h: 8, w: 8 }, { size: 4, h: 4, w: 5 }, { clues: [[4, [128]]] }])
    expect(() => ringSample({ ...holes, ...data }, plan)).toThrow();
  for (const data of [{ params: [] }, { params: [0] }, { params: [3] }, { params: [1, 3] }, { items: [label(1, 3)] }])
    expect(() => ringSample({ ...stars, ...data }, boardPlan(rules)!)).toThrow();
  expect(readRingInput('１２', 'weighted-holes')).toEqual([12]);
  expect(readRingInput('1,2', 'weighted-holes')).toEqual([1, 2]);
  expect(readRingInput('127', 'weighted-holes')).toEqual([127]);
  expect(readRingInput('0,1', 'weighted-holes')).toBeNull();
  expect(readRingInput('41', 'line-digits')).toBeNull();
});

it('keeps the current weight when changing only a count, rejects a smaller board and resets both settings', () => {
  const { store } = session(false), state = store.getState();
  const values = () => store.getState().puzzle.problem.ruleParameters;
  expect(values()).toEqual({ lineHoles: 1, holeWeight: 3 });
  expect(state.setRuleCount('lineStars', 2)).toBe(false);
  expect(state.setRuleCount('holeWeight', 32)).toBe(true);
  expect(state.setRuleCount('lineHoles', 2)).toBe(true);
  expect(values()).toEqual({ lineHoles: 2, holeWeight: 32 });
  expect(validParameters('lineHoles', { lineHoles: 2 }, 16)).toBe(false);
  expect(validParameters('lineHoles', { ...values(), lineStars: 1 }, 16)).toBe(false);
  expect(countFits('lineHoles', { lineHoles: 5, holeWeight: 2 }, { rows: 4, cols: 4 })).toBe(false);
  state.undo();
  expect(values()).toEqual({ lineHoles: 1, holeWeight: 32 });
  state.redo();
  expect(values()).toEqual({ lineHoles: 2, holeWeight: 32 });
  state.newPuzzle({ rows: 4, cols: 4, gridType: 'square' });
  expect(values()).toEqual({ lineHoles: 1, holeWeight: 3 });
});

it('keeps white, unassigned, plain black and marked cells distinct and rejects unrelated symbols', () => {
  for (const star of [true, false]) {
    const { store } = session(star);
    const state = store.getState();
    const ids = lattice({ ...state, referenceMode: 'topology' })!.rows.flat();
    const answer = createEmptyElements();
    const symbol = { pointType: 'cell', size: 'large', color: '#000000', rotation: 0, layer: 'answer' } as const;
    for (const [i, symbolType] of ['cross', 'square-filled', star ? 'star-filled' : 'circle'].entries()) {
      const id = 'answer-' + i;
      answer.symbols[id] = { ...symbol, symbolType, cellId: ids[1 + i], id };
    }
    const board = { ...state, puzzle: { ...state.puzzle, answer } };
    const send = (op: 'check' | 'judge') => programRequest(set(star), board, op).state;
    expect(send('check').value!.slice(0, 4)).toEqual([null, 0, null, 1]);
    expect(send('check').shade!.slice(0, 4)).toEqual([null, 0, 1, 1]);
    expect(send('judge').value!.slice(0, 4)).toEqual([0, 0, 0, 1]);
    expect(send('judge').shade!.slice(0, 4)).toEqual([0, 0, 1, 1]);
    const mark = answer.symbols['answer-2'];
    mark.cellId = ids[star ? 0 : 4];
    expect(() => send('judge')).toThrow();
    mark.cellId = ids[3];
    mark.symbolType = star ? 'circle' : 'star-filled';
    expect(() => send('check')).toThrow();
  }
});

it('restores a plain wall when the marker is undecided and never places markers on white cells', () => {
  const { store } = session();
  const view = solverBoard(store.getState());
  const { result } = prepareRuleBoard(rules, view.grid, view.problem);
  const shade = [0, 1, 1, ...Array(13).fill(0)], value = [0, 0, 1, ...Array(13).fill(0)];
  const answer = view.result(result({ status: 'unique', facts: { shade, value } })).answer!;
  expect(Object.values(answer.symbols).map(v => v.symbolType).sort()).toEqual(['square-filled', 'star-filled']);
  const partial = view.result(result({ status: 'multiple', facts: { shade, value: Array(16).fill(null) } })).partialAnswer!;
  expect(Object.values(partial.symbols).map(v => v.symbolType)).toEqual(['square-filled', 'square-filled']);
  for (const bad of [2, -1, '1', null])
    expect(() => result({ status: 'unique', facts: { shade, value: [0, bad, ...value.slice(2)] } })).toThrow();
  expect(() => result({ status: 'unique', facts: { shade: Array(16).fill(0), value } })).toThrow();
});

it('looks up a wall symbol by the current cell, rejecting stale or repeated keys and ignoring vertices', () => {
  const { store } = session();
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const a = b.cell(0, 1)!.id, z = b.cell(3, 2)!.id, shared = state.topology!.vertices.values().next().value!.id;
  const file = state.exportPuzzle();
  const rename = (s: string, from: string, to: string) => s.replaceAll(JSON.stringify(from), JSON.stringify(to));
  const read = (raw: string, cellId: string) => {
    expect(store.getState().importPuzzle(raw)).toBe(true);
    const answer = createEmptyElements();
    answer.symbols.one = { cellId, id: 'one', pointType: 'cell', symbolType: 'star-filled', size: 'large',
      color: '#000000', rotation: 0, layer: 'answer' };
    const board = { ...store.getState(), puzzle: { problem: { ...createEmptyElements(), ruleParameters: { lineStars: 1 } }, answer } };
    const ask = () => programRequest(rules, board, 'judge').state;
    const sent = ask();
    answer.symbols.two = { ...answer.symbols.one, id: 'two', symbolType: 'square-filled' };
    expect(ask).toThrow();
    return sent.value!.indexOf(1);
  };
  expect(read(rename(file, a, shared), shared)).toEqual(read(file, a));
  const moved = rename(rename(file, a, 'replacement'), z, shared);
  expect(read(moved, shared)).toBe(14);
  expect(() => read(moved, a)).toThrow();
  expect(() => read(moved, 'cell_0_1')).toThrow();
});
