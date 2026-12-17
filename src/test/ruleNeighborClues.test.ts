import { expect, it } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { createEmptyElements } from '../store/slices/elements/state';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { nativeShape } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import { solverBoard } from '../rule-kit/solverBoard';
import type { LineElement } from '../types';
import type { Constraint } from '../rule-kit/sets';

const [unrelated] = readRuleRuntime(checker, puzzleKitHost).programs;
const rules = (operator = 'opposite-pairs'): Constraint[] => [
  { type: 'rule', rule: { type: 'placement', operator } },
  { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
  { type: 'tool', tool: 'tapa:edge' }, { type: 'tool', tool: 'ring-runs' },
  { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'ringRuns' } },
  { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
];
const item = (a: number, b: number, v = 1) => ({ k: 'edge', c: [a, b], v });
const sheet = (items: unknown[]) => ({
  topo: 'square', m: 'shade', h: 2, w: 2, size: 2, params: [], clues: [[3, [1]]], items,
});

function example(constraints = rules(), items = [item(2, 0, 2), item(3, 2)]) {
  const sample = ringSample(sheet(items), boardPlan(constraints)!);
  const program = { ...unrelated, constraints, board: boardPlan(constraints, sample) };
  const { store } = createProgramSession(program, 'Unrelated title', true);
  const state = store.getState();
  const read = () => programRequest(constraints, store.getState(), 'check').puzzle;
  return { state, store, constraints, sample, read };
}

it('projects unordered neighbours without requiring a closed region and undoes a single edge edit', () => {
  const { state, store, sample, read, constraints } = example();
  expect(boardPlan([...constraints].reverse(), sample)).toMatchObject({ sample, region: false, typedEdges: true });
  expect(nativeShape(constraints)?.tools).toContain('edge-equal-gap');
  expect(sample).toEqual({ w: 2, h: 2, cells: [null, null, null, 'seq:1'],
    edgeClues: [null, 'different-wall', 'equal-gap', null] });
  expect(read()).toEqual(sample);
  const original = sheet([item(2, 3), item(0, 2, 2)]);
  expect(ringProblem(constraints, read())).toEqual(original);
  const view = solverBoard(state);
  const [first] = Object.values(state.puzzle.problem.lines);
  state.removeLine(first.id);
  expect(view.matches(store.getState())).toBe(false);
  expect(read().edgeClues!.filter(Boolean)).toHaveLength(1);
  expect(read().cells).toEqual(sample.cells);
  state.undo();
  expect(read()).toEqual(sample);
  state.redo();
  expect(read().edgeClues!.filter(Boolean)).toHaveLength(1);
});

it('requires a compatible mark set, a single reading, white numbers and ordinary runs', () => {
  const dots = rules('equal-pairs');
  const { sample, read } = example(dots, [item(0, 1, 0)]);
  expect(read().edgeClues).toEqual(['equal-dot', null, null, null]);
  const target = boardPlan(dots)!;
  expect(() => ringSample(sheet([item(0, 1, 1)]), target)).toThrow();
  expect(boardPlan(rules(), sample)?.sample).toBeUndefined();
  expect(boardPlan(dots, { ...sample, borders: [0, 0, 0, 0] })?.sample).toBeUndefined();
  for (const edgeClues of [[], new Array(4), ...['room-wall', 'tile-seam', 'equal-gap', 'different-wall', 0]
    .map(mark => [mark, null, null, null])]) {
    expect(boardPlan(dots, { ...sample, edgeClues })?.sample).toBeUndefined();
  }
  expect(boardPlan(dots.slice(1))).toBeUndefined();
  expect(boardPlan([...dots, ...rules().slice(0, 1)])).toBeUndefined();
  expect(boardPlan(rules('circle-turns'))).toBeUndefined();
  for (const rule of ['whiteClues', 'ringRuns']) {
    expect(boardPlan(dots.filter(c => c.type !== 'rule' || c.rule.type !== rule))).toBeUndefined();
  }
  for (const tool of ['tapa:edge', 'ring-runs']) {
    expect(boardPlan(dots.filter(c => c.type !== 'tool' || c.tool !== tool))).toBeUndefined();
  }
});

it('rejects malformed entries, duplicate reversed pairs, diagonal, wrapped and missing neighbours', () => {
  const target = boardPlan(rules())!;
  for (const invalid of [null, 5, {}, { k: 'circle', c: [0, 1], v: 1 }, { ...item(1, 3), t: 'text' },
    { k: 'edge', c: ['0', 1], v: 1 }, { k: 'edge', c: [0, 1, 2], v: 1 }, { k: 'edge', c: [0, 1], v: '1' },
    item(0, 1, 0), item(0, 1, 3), item(0, 1, .5), item(1, 1), item(1, 2), item(0, 3), item(3, 4), item(-1, 0)]) {
    expect(() => ringSample(sheet([invalid]), target)).toThrow();
  }
  for (const other of [item(0, 1), item(1, 0, 2)]) {
    expect(() => ringSample(sheet([item(0, 1), other]), target)).toThrow();
  }
  const wide = ringSample({ ...sheet([item(5, 2, 2)]), w: 3 }, target);
  expect(wide.edgeClues).toEqual([null, null, null, null, null, null, 'equal-gap']);
});

it('uses current incidence for renamed, colliding, moved and missing edge references', () => {
  const { store, constraints } = example();
  const source = JSON.stringify(opaque);
  const named = source.replaceAll('"border / 1"', '"shared"');
  const moved = named.replaceAll('"shared"', '"other"').replaceAll('"border / 7"', '"shared"');
  function read(file: string, edgeId: string, from: string, to: string) {
    expect(store.getState().importPuzzle(file)).toBe(true);
    const problem = createEmptyElements();
    const state = { ...store.getState(), currentSchemaId: null, puzzle: { problem, answer: createEmptyElements() } };
    const line: LineElement = { id: 'entry', lineTarget: 'edge', layer: 'problem', style: 'dashed',
      color: '#00ff44', thickness: 'normal', boundaryClue: 'different-wall', fromType: 'vertex',
      toType: 'vertex', edgeId, from, to };
    problem.lines.entry = line;
    const query = () => programRequest(constraints, state, 'judge').puzzle;
    const { items } = ringProblem(constraints, query());
    problem.lines.second = { ...line, id: 'second', from: to, to: from };
    expect(query).toThrow();
    delete problem.lines.second;
    for (const change of [{ edgeId: 'edge-v-0-1' }, { edgeId: 'border / 2' }, { to: 'vertex-0-0' },
      { fromType: 'cell' as const }, { layer: 'answer' as const }, { isFree: true }, { directed: true as const },
      { boundaryClue: 'tile-seam' as const }, { boundaryClue: 'equal-dot' as const }]) {
      problem.lines.entry = { ...line, ...change };
      expect(query).toThrow();
    }
    return items;
  }
  expect(read(source, 'border / 1', 'a', 'c')).toEqual([item(0, 1)]);
  expect(read(named, 'shared', 'c', 'a')).toEqual([item(0, 1)]);
  expect(read(moved, 'shared', 'a', 'v/6')).toEqual([item(2, 3)]);
  expect(() => read(source, 'a|b', 'a|b', 'c')).toThrow();
});
