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
import { solverBoard } from '../rule-kit/solverBoard';
import { prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { readRuleRuntime } from '../rule-kit/runtime';
import { createProgramSession } from '../rule-kit/session';
import type { Constraint } from '../rule-kit/sets';

const rules: Constraint[] = [
  { type: 'action', action: 'shade' }, { type: 'action', action: 'cellValue' },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  { type: 'rule', rule: { type: 'readClue', operator: 'paired-walls' } },
  { type: 'rule', rule: { type: 'annotation', operator: 'disjoint-walls' } },
  { type: 'rule', rule: { type: 'whiteClues' } },
  { type: 'tool', tool: 'tapa:region' },
  { type: 'rule', rule: { type: 'noSquare', color: 'black' } },
  { type: 'output', layer: 'value' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'tapa:grey' }, { type: 'tool', tool: 'ring-runs' },
];
const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const gray = { k: 'grey', v: 0, c: [6] };
const caption = { k: 'region', v: 0, c: [5], t: '①②' };
const sheet = { topo: 'square', h: 3, w: 4, size: 3, clues: [[0, [0]], [5, [1]], [6, [2]]],
  items: [caption, gray], params: [], m: 'shade,grey' };
const plan = boardPlan(rules)!;
const sample = ringSample(sheet, plan);
const session = () => createProgramSession({ ...base, constraints: rules, board: boardPlan(rules, sample) }, 'Renamed', true);

it('collects lengths by ink from two clue layers, independently of title and constraint order', () => {
  expect(boardPlan([...rules].reverse())).toEqual(plan);
  expect(plan.region).toBe(false);
  expect(answerInputs(plan)).toEqual({ cells: 'surfaces' });
  expect(sample.cells.slice(5, 7)).toEqual(['text:1,①,②', 'text:2']);
  expect(sample.background?.filter(Boolean)).toHaveLength(1);
  for (const tool of ['tapa:grey', 'tapa:region', 'ring-runs'])
    expect(clueMeaning(tool, plan)).toMatchObject({ type: 'readClue', operator: 'paired-walls' });
  expect(ringProblem(rules, sample)).toEqual(sheet);
  expect(ringSample({ ...sheet, items: [gray, caption] }, plan)).toEqual(sample);
  for (const constraint of rules.filter(r => r.type === 'tool' || r.type === 'action'))
    expect(boardPlan(rules.filter(r => r !== constraint))).toBeUndefined();
  expect(boardPlan(rules.map(r => r.type === 'rule' && r.rule.type === 'readClue' ?
    { ...r, rule: { ...r.rule, operator: 'one-of-two-colors' } } : r))).toBeUndefined();
});

it('rejects ambiguous, repeated or missing captions at both boundaries', () => {
  for (const items of [
    [caption, caption], [gray, gray], [caption, { ...gray, c: [5] }], [gray, { ...caption, c: [6] }],
    [{ ...gray, c: [4] }], [{ ...caption, c: [4] }], [{ ...caption, c: [0] }], [{ ...caption, c: [12] }],
    [{ ...caption, c: [5, 6] }], [{ ...caption, c: ['5'] }], [{ ...caption, k: 'label' }],
    ...['', '0', '1', '⓪', '①1', '①③④', '⑥', '①,②'].map(t => [{ ...caption, t }]),
  ]) expect(() => ringSample({ ...sheet, items }, plan)).toThrow();
  for (const slot of [4, 5]) {
    const background = sample.background!.map((on, i) => on || i === slot);
    expect(boardPlan(rules, { ...sample, background })?.sample).toBeUndefined();
  }
  for (const mark of ['text:②,1', 'text:1,⓪', 'seq:1,①', 'text:1①', 'text:①']) {
    const cells = sample.cells.map((s, i) => i === 5 ? mark : s);
    expect(() => ringProblem(rules, { ...sample, cells })).toThrow();
  }
});

it('fits the two lists on one eight-cell ring with space even between different colors', () => {
  const input = (s: string) => readRingInput(s, 'paired-walls');
  const symbols = '⓪①②③④⑤⑥⑦⑧';
  const possible = new Set<string>();
  for (let n = 0; n < 3 ** 8; n++) {
    const ring = n.toString(3).padStart(8, '0');
    const gap = ring.indexOf('0');
    const runs = (ring.slice(gap) + ring.slice(0, gap)).split(/0+/).filter(Boolean);
    if (runs.some(s => s.includes('1') && s.includes('2'))) continue;
    const lengths = (color: string) => runs.filter(s => s[0] === color).map(s => s.length).sort();
    const dark = lengths('1'), light = lengths('2');
    if (!dark.length && light.length) continue;
    possible.add([...dark, ...light.map(len => symbols[len])].join(',') || '0');
  }
  const accepted = new Set<string>();
  const check = (dark: number[], light: number[]) => {
    const label = [...dark, ...light.map(len => symbols[len])].join(',');
    if (input(label)) accepted.add(label);
    if (dark.length + light.length >= 4) return;
    if (!light.length) for (let i = dark.at(-1) ?? 0; i <= 8; i++) check([...dark, i], []);
    for (let i = light.at(-1) ?? 1; i <= 8; i++) check(dark, [...light, i]);
  };
  check([], []);
  expect(accepted).toEqual(possible);
  expect(input('１、２ ②')).toEqual(['1,2,②']);
  expect(input('1①②')).toEqual(['1,①,②']);
  for (const str of ['1①1', '③', '0①', '⑥', '1,③③', '1⓪', '1,,2', '1,', '⑴', '?']) expect(input(str)).toBeNull();
});

it('keeps a background and a caption mutually exclusive across edits and undo', () => {
  const { store } = session();
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const mixed = b.cell(1, 1)!.id, single = b.cell(1, 2)!.id;
  const background = { layer: 'problem' as const, color: grayClueColor };
  const send = () => programRequest(rules, store.getState(), 'check').puzzle;
  expect(state.addSurface({ ...background, cellId: mixed })).toBe('');
  expect(state.addSurface({ ...background, cellId: b.cell(2, 3)!.id })).toBe('');
  expect(state.setRingClue(single, '1,①')).toBe(false);
  const number = Object.values(state.puzzle.problem.numbers).find(n => n.cellId === single)!;
  state.updateNumber(number.id, '1,①');
  expect(send()).toEqual(sample);
  expect(state.setRingClue(single, '')).toBe(true);
  expect(send().background?.some(Boolean)).toBe(false);
  state.undo();
  expect(send()).toEqual(sample);
  expect(state.setRingClue(mixed, '1,2,②')).toBe(true);
  expect(send().cells[5]).toBe('text:1,2,②');
  state.undo();
  expect(send()).toEqual(sample);
  const view = solverBoard(state);
  const wrong = structuredClone(view.problem);
  const center = Object.values(wrong.numbers).find(n => n.value === '1,①,②')!;
  const [surface] = Object.values(wrong.surfaces);
  surface.cellId = center.cellId;
  expect(() => prepareRuleBoard(rules, view.grid, wrong)).toThrow();
});

it('locates a caption on the current board, ignoring matching vertex keys and refusing duplicates', () => {
  const { store } = session();
  const state = store.getState();
  const b = lattice({ ...state, referenceMode: 'topology' })!;
  const a = b.cell(0, 1)!.id, z = b.cell(2, 3)!.id, shared = state.topology!.vertices.values().next().value!.id;
  const file = state.exportPuzzle();
  const rename = (s: string, from: string, to: string) => s.replaceAll(JSON.stringify(from), JSON.stringify(to));
  const read = (raw: string, cellId: string) => {
    expect(store.getState().importPuzzle(raw)).toBe(true);
    const problem = createEmptyElements();
    const [entry] = Object.values(state.puzzle.problem.numbers);
    problem.numbers.one = { ...entry, cellId, value: '1,②', id: 'one' };
    const board = { ...store.getState(), puzzle: { problem, answer: createEmptyElements() } };
    const ask = () => programRequest(rules, board, 'check').puzzle;
    const sent = ask();
    problem.numbers.two = { ...entry, cellId, value: '2', id: 'two' };
    expect(ask).toThrow();
    return sent.cells.indexOf('text:1,②');
  };
  expect(read(rename(file, a, shared), shared)).toEqual(read(file, a));
  const moved = rename(rename(file, a, 'replacement'), z, shared);
  expect(read(moved, shared)).toBe(11);
  expect(() => read(moved, a)).toThrow();
  expect(() => read(moved, 'cell_0_1')).toThrow();
});
