import { it, expect } from 'vitest';
import checker from '../../e2e/fixtures/checker-counts.json';
import opaque from '../../e2e/fixtures/slitherlink-opaque-board.json';
import { createEmptyElements } from '../store/slices/elements/state';
import { boardPlan } from '../rule-kit/boardPlan';
import { puzzleKitHost } from '../rule-kit/host';
import { nativeShape, prepareRuleBoard } from '../rule-kit/nativeProgram';
import { programRequest } from '../rule-kit/programCheck';
import { ringProblem, ringSample } from '../rule-kit/ringProblem';
import { createProgramSession } from '../rule-kit/session';
import { readRuleRuntime } from '../rule-kit/runtime';
import { solverBoard } from '../rule-kit/solverBoard';
import type { Constraint } from '../rule-kit/sets';

const [base] = readRuleRuntime(checker, puzzleKitHost).programs;
const item = (slot: number, t = 'A', v = 0) => ({ k: 'sym', c: [slot], t, v });
const sheet = (items: unknown[], path = false) => ({
  topo: 'square', m: path ? 'shade,line' : 'shade', w: 3, h: 2, size: 2, params: [], items, clues: [[2, [1]]],
});
const rules = (operator: string, path = operator === 'match-letters'): Constraint[] => {
  const result: Constraint[] = [
    { type: 'rule', rule: { type: path ? 'annotation' : 'placement', operator } },
    { type: 'action', action: 'shade' }, { type: 'output', layer: 'shade' },
    { type: 'tool', tool: 'ring-runs' }, { type: 'tool', tool: 'tapa:sym' },
    { type: 'rule', rule: { type: 'whiteClues' } }, { type: 'rule', rule: { type: 'ringRuns' } },
    { type: 'rule', rule: { type: 'tapaBoard', grid: 'square' } },
  ];
  if (path) result.push({ type: 'action', action: 'cellLine' }, { type: 'output', layer: 'line' });
  return result.reverse();
};
function example(operator: string, glyph: string) {
  const constraints = rules(operator);
  const path = operator === 'match-letters';
  const input = sheet([item(0, glyph, +path), item(4, glyph, +path)], path);
  const sample = ringSample(input, boardPlan(constraints)!);
  const program = { ...base, constraints, board: boardPlan(constraints, sample) };
  const { store } = createProgramSession(program, 'Arbitrary name', true);
  const read = () => programRequest(constraints, store.getState(), 'check');
  return { constraints, store, input, read };
}

it('uses the declared placement or path to distinguish the same letter in the same cells', () => {
  for (const op of ['one-per-symbol', 'unshaded-symbols', 'match-letters']) {
    const { constraints, input, read, store } = example(op, 'Z');
    expect(nativeShape(constraints)?.tools).toEqual(new Set(['letter', 'ring-runs']));
    expect(read().puzzle.cells).toEqual(['glyph:Z', null, 'seq:1', null, 'glyph:Z', null]);
    expect(ringProblem(constraints, read().puzzle)).toEqual(input);
    const state = store.getState();
    state.setActiveLayer('answer');
    const { cellId } = Object.values(state.puzzle.problem.symbols)[0];
    expect(state.addSurface({ layer: 'answer', color: '#000000', cellId })).toBeTruthy();
    expect(read().state.shade?.[0]).toBe(1);
    if (op === 'match-letters') expect(read().state.line).toEqual(Array(7).fill(null));
    else expect(read().state.line).toBeUndefined();
  }
});

it('requires the matching tool, type of predicate, and answer layers', () => {
  for (const op of ['equal-attacks', 'one-per-symbol', 'unshaded-symbols', 'match-letters']) {
    const cs = rules(op);
    for (const entry of cs) expect(boardPlan(cs.filter(c => c !== entry))).toBeUndefined();
    expect(boardPlan(rules(op, op !== 'match-letters'))).toBeUndefined();
    expect(boardPlan([...cs, { type: 'tool', tool: 'tapa:circle' }])).toBeUndefined();
    expect(boardPlan([...cs, { type: 'rule', rule: { type: 'placement', operator: 'equal-attacks' } }])).toBeUndefined();
  }
  for (const op of ['__proto__', 'constructor', 'unknown', 'snake-cover']) expect(boardPlan(rules(op))).toBeUndefined();
});

it('accepts the ten piece glyphs supported by the solver, but never as letters or shaded clues', () => {
  for (const glyph of [...'♔♕♖♗♘♚♛♜♝♞']) {
    const { store, constraints, read, input } = example('equal-attacks', glyph);
    expect(nativeShape(constraints)?.tools).toEqual(new Set(['piece', 'ring-runs']));
    expect(ringProblem(constraints, read().puzzle)).toEqual(input);
    const state = store.getState(), view = solverBoard(state);
    const { result } = prepareRuleBoard(constraints, view.grid, view.problem);
    expect(() => result({ status: 'unique', facts: { shade: [1, 1, 0, 0, 0, 0] } })).toThrow('Shaded white clue');
    const { cellId } = Object.values(state.puzzle.problem.symbols)[0];
    state.setActiveLayer('answer');
    expect(state.addSurface({ cellId, layer: 'answer', color: '#000000' })).toBe('');
    expect(() => ringSample(input, boardPlan(rules('one-per-symbol'))!)).toThrow();
  }
  for (const glyph of ['♟', '♙', 'A', '♔♕', '?', '']) expect(() => example('equal-attacks', glyph)).toThrow();
});

it('rejects duplicate, overloaded, out-of-range, mistyped and conflicting letter slots', () => {
  for (const op of ['one-per-symbol', 'unshaded-symbols', 'match-letters']) {
    const plan = boardPlan(rules(op))!;
    const path = op === 'match-letters';
    const first = item(0, 'A', +path), other = item(3, 'Y', +path);
    for (const invalid of [null, {}, first, item(3, 'Y', +!path), { ...other, t: 'a' }, { ...other, t: 'AA' },
      { ...other, t: ' A' }, { ...other, t: 'Ａ' }, { ...other, t: '♘' }, { ...other, k: 'ctext' },
      { ...other, extra: 1 }, ...[[2], [6], [-1], ['1'], [3.5], [3, 5], []].map(c => ({ ...other, c }))])
      expect(() => ringSample(sheet([first, invalid], path), plan)).toThrow();
    expect(() => ringSample(sheet([first], !path), plan)).toThrow();
  }
});

it('looks up an endpoint by cell on the current board even with a same-named vertex', () => {
  const { store, constraints } = example('match-letters', 'A');
  const file = JSON.stringify(opaque);
  const renamed = file.replaceAll('"a|b"', '"42"');
  const moved = renamed.replaceAll('"42"', '"swap"').replaceAll('"cell-0-0"', '"42"').replaceAll('"swap"', '"cell-0-0"');
  function read(source: string, cellId: string) {
    expect(store.getState().importPuzzle(source)).toBe(true);
    const problem = createEmptyElements();
    problem.symbols.s = { cellId, id: 's', layer: 'problem', symbolType: 'text-clue:Z', pointType: 'cell',
      rotation: 0, color: '#000000', size: 'large' };
    const view = { ...store.getState(), currentSchemaId: null, puzzle: { problem, answer: createEmptyElements() } };
    const request = () => programRequest(constraints, view, 'check').puzzle;
    const { items } = ringProblem(constraints, request());
    problem.symbols.s.rotation = 90;
    expect(request).toThrow();
    problem.symbols.s.rotation = 0;
    problem.symbols.s.pointType = 'vertex';
    expect(request).toThrow();
    return items;
  }
  expect(read(file, 'a|b')).toEqual([item(0, 'Z', 1)]);
  expect(read(renamed, '42')).toEqual([item(0, 'Z', 1)]);
  expect(read(moved, '42')).toEqual([item(1, 'Z', 1)]);
  expect(() => read(renamed, 'a|b')).toThrow();
  expect(() => read(file, 'cell-9-9')).toThrow();
});
