import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { createEmptyElements } from '../store/slices/elements/state';
import { boardPlan, grayClueColor } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { prepareRuleBoard, nativeShape } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import { solverBoard } from '../rule-kit/solverBoard';
import type { Constraint } from '../rule-kit/sets';

const [unrelated] = readRuleRuntime(checker, puzzleKitHost).programs;
const base: Constraint[] = [
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:grey' },
  { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
];
const candidates: Constraint[] = [...base, { type: 'rule', rule: { type: 'readClue', operator: 'candidate-digits' } }];
const fixed: Constraint[] = [...base, { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'equalColors', except: 'clues' } }];
const gray = (c: unknown[]) => ({ k: 'grey', c, v: 0 });
const sheet = (items: unknown[], clues: unknown[] = [[0, [1, 2]]]) =>
  ({ topo: 'square', m: 'shade', h: 2, w: 2, size: 2, params: [], clues, items });
const fill = { layer: 'problem', color: grayClueColor, displayMode: 'fill' } as const;
const ink = { layer: 'answer', color: '#000000' } as const;

function example(rules: Constraint[]) {
  const constraints = [...rules].reverse();
  const sample = ringSample(sheet([gray([2]), gray([0])]), boardPlan(constraints)!);
  const program = { ...unrelated, constraints, board: boardPlan(constraints, sample) };
  const { store } = createProgramSession(program, 'Another name', true);
  const state = store.getState();
  const number = Object.values(state.puzzle.problem.numbers)[0];
  const sites = Object.values(state.puzzle.problem.surfaces);
  const stacked = sites.find(s => s.cellId === number.cellId)!;
  const plain = sites.find(s => s.cellId !== number.cellId)!;
  const read = () => programRequest(constraints, store.getState(), 'check');
  const send = () => ringProblem(constraints, read().puzzle);
  return { state, store, constraints, number, stacked, plain, read, send };
}

it('keeps the background independent when changing, removing or replacing a ring clue', () => {
  const { state, store, number, stacked, send } = example(fixed);
  const id = number.cellId;
  expect(state.canUndo()).toBe(false);
  const original = sheet([gray([0, 2])]);
  expect(send()).toEqual(original);
  state.setActiveLayer('problem');
  state.removeSurface(stacked.id);
  expect(send()).toEqual(sheet([gray([2])]));
  expect(store.getState().puzzle.problem.numbers[number.id]).toEqual(number);
  state.addSurface({ ...fill, cellId: id });
  expect(send()).toEqual(original);
  expect(state.setRingClue(id, '')).toBe(true);
  expect(send()).toEqual(sheet([gray([0, 2])], []));
  expect(state.setRingClue(id, '1,1')).toBe(true);
  expect(send()).toEqual(sheet([gray([0, 2])], [[0, [1, 1]]]));
  for (let i = 0; i < 4; i++) state.undo();
  expect(send()).toEqual(original);
  expect(store.getState().puzzle.problem.surfaces[stacked.id]).toEqual(stacked);
});

it.each([fixed, candidates].map(rules => ({ rules })))('only locks a background when required by its rule', ({ rules }) => {
  const { state, store, stacked, plain, read, constraints } = example(rules);
  state.setActiveLayer('answer');
  const blocks = rules === fixed;
  expect(read().state.shade).toEqual(blocks ? [0, null, 0, null] : [null, null, null, null]);
  expect(state.addSurface({ ...ink, cellId: stacked.cellId })).toBe('');
  expect(!!state.addSurface({ ...ink, cellId: plain.cellId })).toBe(!blocks);
  const view = solverBoard(state);
  const { result } = prepareRuleBoard(constraints, view.grid, view.problem);
  const solve = () => result({ status: 'unique', facts: { shade: [0, 1, 1, 0] } });
  if (blocks) expect(solve).toThrow('Shaded white clue');
  else expect(solve().answer).toBeDefined();
  expect(store.getState().puzzle.problem.surfaces[plain.id]).toEqual(plain);
});

it('changes the permitted number of candidates without treating the cell as a fixed white site', () => {
  const { state, store, plain, send, read } = example(candidates);
  const id = plain.cellId;
  state.setActiveLayer('answer');
  expect(state.addSurface({ ...ink, cellId: id })).toBeTruthy();
  state.setActiveLayer('problem');
  expect(state.setRingClue(id, '0,3,5,5')).toBe(true);
  expect(send().clues).toContainEqual([2, [0, 3, 5, 5]]);
  expect(store.getState().puzzle.answer.surfaces).toEqual({});
  for (const bad of ['-1', '+', '9', '1,2,3,4,5,6,7,8,8', '?']) expect(state.setRingClue(id, bad)).toBe(false);
  state.undo();
  expect(read().state.shade?.[2]).toBe(1);
  expect(store.getState().puzzle.problem.surfaces[plain.id]).toEqual(plain);
  state.removeSurface(plain.id);
  state.addSurface({ ...fill, cellId: id });
  expect(read().state.shade?.[2]).toBe(1);
});

it('refuses unknown, duplicate and mixed background instructions before opening a sample', () => {
  expect(nativeShape(candidates)?.tools).toEqual(new Set(['ring-runs', 'gray']));
  for (const input of [fixed, candidates]) {
    const plan = boardPlan(input)!;
    for (const bad of [gray([]), gray([-1]), gray([4]), gray(['1']), gray([1, 1]), gray([0]), null,
      { ...gray([1]), k: 'region' }, { ...gray([1]), v: 1 }, { ...gray([1]), t: 'x' }])
      expect(() => ringSample(sheet([gray([0]), bad]), plan)).toThrow();
    const sample = ringSample(sheet([]), plan);
    expect(ringProblem(input, sample).items).toEqual([]);
    for (const background of [undefined, [false], [false, false, false, 0], Array(4), [true, true, true, true, true]])
      expect(boardPlan(input, { ...sample, background })?.sample).toBeUndefined();
    for (const tool of ['ring-runs', 'tapa:grey'])
      expect(boardPlan(input.filter(c => c.type !== 'tool' || c.tool !== tool))).toBeUndefined();
    expect(boardPlan([...input, { type: 'tool', tool: 'tapa:out' }])).toBeUndefined();
    expect(boardPlan([...input, { type: 'rule', rule: { type: 'placement', operator: 'maximize-wall' } }])).toBeUndefined();
  }
});

it('resolves opaque sites only on the current board, even with equal vertex, edge and cell keys', () => {
  const { store } = example(fixed);
  const file = JSON.stringify(opaque);
  const renamed = file.replaceAll('"a|b"', '"42"');
  const moved = renamed.replaceAll('"42"', '"swap"').replaceAll('"cell-0-0"', '"42"').replaceAll('"swap"', '"cell-0-0"');
  function read(source: string, cellId: string) {
    expect(store.getState().importPuzzle(source)).toBe(true);
    const problem = createEmptyElements();
    problem.surfaces.s = { ...fill, cellId, id: 's' };
    const state = { ...store.getState(), currentSchemaId: null, puzzle: { problem, answer: createEmptyElements() } };
    const request = () => programRequest(fixed, state, 'check').puzzle;
    const { items } = ringProblem(fixed, request());
    problem.surfaces.copy = { ...fill, cellId, id: 'copy' };
    expect(request).toThrow();
    delete problem.surfaces.copy;
    problem.surfaces.s.layer = 'answer';
    expect(request).toThrow();
    return items;
  }
  expect(read(file, 'a|b')).toEqual([gray([0])]);
  expect(read(renamed, '42')).toEqual([gray([0])]);
  expect(read(moved, '42')).toEqual([gray([1])]);
  expect(() => read(renamed, 'a|b')).toThrow();
  expect(() => read(file, 'cell-9-9')).toThrow();
});

const enclosed: Constraint[] = [
  ...base,
  { type: 'tool', tool: 'tapa:region' },
  { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'placement', operator: 'inner-and-outer' } },
];
const square = (slot: number, t: string) => ({ k: 'region', v: 0, c: [slot], t });
const inner = (items: unknown[], clues: unknown[] = [[0, [1]]]) =>
  ({ ...sheet(items, clues), size: 4, w: 4, h: 4 });

it('maps a printed square and an ordinary clue to the same editor without enabling a room tool', () => {
  const board = boardPlan([...enclosed].reverse())!;
  expect(board).toMatchObject({ background: 'enclosed', region: false, ring: 'runs', numberClues: 'white' });
  expect(nativeShape(enclosed)?.tools).toEqual(new Set(['ring-runs', 'gray']));
  const sample = ringSample(inner([square(9, '3·3'), gray([9, 5]), square(5, '0')]), board);
  expect(sample.cells[0]).toBe('seq:1');
  expect(sample.cells[5]).toBe('seq:0');
  expect(sample.cells[9]).toBe('seq:3,3');
  expect(ringProblem(enclosed, sample)).toEqual(inner([gray([5]), gray([9]), square(5, '0'), square(9, '3·3')]));
  // The alternative exchange form with a plain number on a gray cell has the same meaning.
  expect(ringSample(inner([gray([5, 9])], [[5, [0]], [9, [3, 3]], [0, [1]]]), board)).toEqual(sample);
  for (const constraint of enclosed) {
    if (constraint.type !== 'output' && constraint.type !== 'action')
      expect(boardPlan(enclosed.filter(c => c !== constraint))).toBeUndefined();
  }
  expect(boardPlan([...enclosed, { type: 'tool', tool: 'tapa:out' }])).toBeUndefined();
  expect(boardPlan([...enclosed, { type: 'rule', rule: { type: 'placement', operator: 'matching-regions' } }])).toBeUndefined();
});

it('changes the reachability clue and the number independently, including after a resize', () => {
  const input = inner([gray([5]), square(5, '1·2')]);
  const sample = ringSample(input, boardPlan(enclosed)!);
  const program = { ...unrelated, constraints: enclosed, board: boardPlan(enclosed, sample) };
  const { store } = createProgramSession(program, 'Another label', true);
  const state = store.getState();
  const [site] = Object.values(state.puzzle.problem.surfaces);
  const send = () => ringProblem(enclosed, programRequest(enclosed, store.getState(), 'check').puzzle);
  state.setActiveLayer('problem');
  state.removeSurface(site.id);
  expect(send()).toEqual(inner([], [[0, [1]], [5, [1, 2]]]));
  state.undo();
  expect(send()).toEqual(input);
  state.resizeGrid({ cols: 5 });
  expect(send().items).toEqual([gray([6]), square(6, '1·2')]);
  state.undo();
  expect(send()).toEqual(input);
  const next = store.getState();
  expect(next.setRingClue(site.cellId, '?')).toBe(true);
  expect(send()).toEqual(inner([gray([5])], [[0, [1]], [5, [-1]]]));
  expect(next.setRingClue(site.cellId, '')).toBe(true);
  expect(send()).toEqual(inner([gray([5])]));
  next.setActiveLayer('answer');
  expect(programRequest(enclosed, store.getState(), 'check').state.shade?.[5]).toBe(0);
  expect(next.addSurface({ ...ink, cellId: site.cellId })).toBe('');
  const view = solverBoard(store.getState());
  const { result } = prepareRuleBoard(enclosed, view.grid, view.problem);
  const shade = Array(16).fill(0);
  shade[5] = 1;
  expect(() => result({ status: 'unique', facts: { shade } })).toThrow('Shaded white clue');
});

it('requires one unambiguous gray site per printed number and rejects malformed groups', () => {
  const board = boardPlan(enclosed)!;
  for (const bad of [
    square(6, '1'), square(-1, '2'), square(16, '2'), square(5, '1,2'), square(5, '1·6'),
    square(5, '0·2'), square(5, '2·'), square(5, '11'), square(5, '?'), { ...square(5, '1'), v: 3 },
    { ...square(5, '1'), c: [5, 6] }, { ...square(5, '1'), extra: true }, gray([5]), null,
  ]) expect(() => ringSample(inner([gray([5]), bad]), board)).toThrow();
  expect(() => ringSample(inner([gray([5]), square(5, '1'), square(5, '2')]), board)).toThrow();
  expect(() => ringSample(inner([gray([5]), square(5, '1')], [[5, [1]]]), board)).toThrow();
});
